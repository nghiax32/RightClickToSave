"""Smoke test: loads the unpacked extension in headless Chromium and checks the main flows.

Covers: service worker start-up (context menu, alarm), capture + storage, side panel rendering,
safe rendering of untrusted content, in-panel delete confirmation, multi-select, export/import, the Notion request builder, and the options page.
Context menu clicks and the badge cannot be driven in headless mode; the modules they call are tested instead.

Requirements: Python 3 with `playwright` installed and `playwright install chromium`.
Run from the repository root: python tests/e2e/smoke.py
"""

import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

EXTENSION_DIR = Path(__file__).resolve().parents[2]

results = []
errors = []


def check(name, condition, detail=""):
    results.append((name, bool(condition)))
    print(f"{'PASS' if condition else 'FAIL'}  {name}{f'  ({detail})' if detail and not condition else ''}")


def watch(page, label):
    page.on("pageerror", lambda error: errors.append(f"{label}: {error}"))
    page.on("console", lambda msg: msg.type == "error" and errors.append(f"{label}: {msg.text}"))


def main():
    with tempfile.TemporaryDirectory() as profile, sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            profile,
            channel="chromium",
            headless=True,
            args=[
                f"--disable-extensions-except={EXTENSION_DIR}",
                f"--load-extension={EXTENSION_DIR}",
            ],
        )
        try:
            run(context)
        finally:
            context.close()

    for error in errors:
        print(f"ERROR {error}")
    failed = [name for name, ok in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed, {len(errors)} console error(s).")
    return 1 if failed or errors else 0


def run(context):
    worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
    extension_id = worker.url.split("/")[2]
    base = f"chrome-extension://{extension_id}"
    check("service worker started", worker.url.endswith("/src/background/service-worker.js"), worker.url)

    worker.evaluate("() => new Promise((resolve) => setTimeout(resolve, 500))")
    menu_ok = worker.evaluate(
        "() => chrome.contextMenus.update('save', {}).then(() => true, () => false)"
    )
    check("context menu 'save' registered", menu_ok)
    alarm = worker.evaluate("() => chrome.alarms.get('sync-pending')")
    check("sync alarm registered", alarm and alarm.get("periodInMinutes") == 5, alarm)

    # --- Pure modules and storage, exercised from an extension page (module imports are allowed there).
    page = context.new_page()
    watch(page, "sidepanel")
    page.goto(f"{base}/src/sidepanel/sidepanel.html")

    captured = page.evaluate(
        """async () => {
          const { buildItem } = await import('/src/core/capture.js');
          const tab = { url: 'https://example.com/article', title: 'Example article' };
          return {
            text: buildItem({ selectionText: '  hello\\n  world  ', pageUrl: tab.url }, tab),
            link: buildItem({ linkUrl: 'https://example.org/x', selectionText: 'Link text', pageUrl: tab.url }, tab),
            image: buildItem({ mediaType: 'image', srcUrl: 'data:image/png;base64,AAA', pageUrl: tab.url }, tab),
            page: buildItem({ pageUrl: tab.url }, tab),
            long: buildItem({ selectionText: 'x'.repeat(500), pageUrl: tab.url }, tab),
          };
        }"""
    )
    check("capture: text type and one-line title", captured["text"]["type"] == "text" and captured["text"]["title"] == "hello world")
    check("capture: link keeps URL, selection as title", captured["link"]["type"] == "link"
          and captured["link"]["url"] == "https://example.org/x" and captured["link"]["title"] == "Link text")
    check("capture: data: image URL dropped", captured["image"]["type"] == "image" and captured["image"]["url"] is None)
    check("capture: page uses tab title", captured["page"]["type"] == "page" and captured["page"]["title"] == "Example article")
    check("capture: title truncated to 200", len(captured["long"]["title"]) == 200)

    # Store items, including hostile content, and check the side panel renders them safely.
    page.evaluate(
        """async () => {
          const { buildItem } = await import('/src/core/capture.js');
          const { putItem } = await import('/src/core/store.js');
          const tab = { url: 'https://example.com/a', title: 'Page A' };
          await putItem(buildItem({ selectionText: 'First note', pageUrl: tab.url }, tab, { id: 'one' }));
          await putItem({
            ...buildItem({ pageUrl: tab.url }, tab, { id: 'evil' }),
            title: '<img src=x onerror="window.__xss = 1">',
            url: 'javascript:window.__xss = 1',
          });
        }"""
    )
    page.wait_for_function("document.querySelectorAll('#list .item').length === 2", timeout=5000)
    check("side panel lists stored items", page.locator("#list .item").count() == 2)
    evil = page.locator('.item[data-id="evil"]')
    check("untrusted title rendered as text", evil.locator(".title").inner_text().startswith("<img"))
    check("javascript: URL not linked", evil.locator("a.title").count() == 0)
    check("no injected element", page.locator("#list img").count() == 0 and not page.evaluate("window.__xss"))

    page.locator('.item[data-id="one"] button[data-action="toggle"]').click()
    page.wait_for_function("document.querySelectorAll('#list .item').length === 1", timeout=5000)
    status = page.evaluate("async () => (await import('/src/core/store.js')).getItem('one').then((i) => i.status)")
    check("mark done updates storage and inbox filter", status == "done")

    page.locator('.filters button[data-status="all"]').click()
    page.locator("#search").fill("first")
    check("search filters items", page.locator("#list .item").count() == 1)
    page.locator("#search").fill("")

    # Export / import round trip.
    transfer = page.evaluate(
        """async () => {
          const { toJson, toMarkdown, parseImport } = await import('/src/core/transfer.js');
          const { listItems } = await import('/src/core/store.js');
          const items = await listItems();
          const parsed = parseImport(toJson(items));
          let rejected = false;
          try { parseImport('{"items": []}'); } catch { rejected = true; }
          const partial = parseImport(JSON.stringify({ format: 'rightclicktosave', version: 1,
            items: [{ id: 'ok', type: 'text', savedAt: '2026-01-01T00:00:00Z' }, { id: 'bad' }] }));
          return { count: items.length, roundTrip: parsed.items.length, rejected,
                   partial: [partial.items.length, partial.skipped], markdown: toMarkdown(items) };
        }"""
    )
    check("export/import round trip", transfer["roundTrip"] == transfer["count"])
    check("import rejects foreign files", transfer["rejected"])
    check("import skips invalid entries", transfer["partial"] == [1, 1], transfer["partial"])
    check("markdown export contains items", "First note" in transfer["markdown"])

    # Delete confirmation in the panel, multi-select and Escape. No browser dialog may open.
    dialogs = []
    page.on("dialog", lambda dialog: (dialogs.append(dialog.message), dialog.dismiss()))
    evil = page.locator('.item[data-id="evil"]')
    evil.locator('button[data-action="delete"]').click()
    check("delete asks for confirmation in the panel", evil.locator(".confirm").is_visible())
    page.keyboard.press("Escape")
    check("Escape cancels the delete confirmation",
          evil.locator(".actions").count() == 1 and page.locator("#list .item").count() == 2)

    page.locator("#select-mode").click()
    check("select mode shows checkboxes and the bulk bar",
          page.locator("#list .select").count() == 2 and page.locator("#bulk").is_visible())
    evil.locator("time").click()
    check("clicking an item selects it", page.locator("#bulk label").inner_text() == "1 selected")
    page.locator('#bulk button[data-bulk="done"]').click()
    page.wait_for_function("document.querySelector('.item[data-id=\"evil\"]').classList.contains('done')", timeout=5000)
    statuses = page.evaluate(
        "async () => (await (await import('/src/core/store.js')).listItems()).map((i) => i.status)"
    )
    check("bulk mark done updates storage and leaves select mode",
          statuses == ["done", "done"] and not page.locator("#bulk").is_visible(), statuses)

    page.locator("#select-mode").click()
    page.keyboard.press("Escape")
    check("Escape leaves select mode", not page.locator("#bulk").is_visible())

    page.locator("#select-mode").click()
    page.locator("#select-all").click()
    page.locator('#bulk button[data-bulk="delete"]').click()
    page.keyboard.press("Escape")
    check("Escape cancels the bulk delete confirmation",
          page.locator("#bulk label").inner_text() == "2 selected" and page.locator("#list .item").count() == 2)
    page.locator('#bulk button[data-bulk="delete"]').click()
    page.locator('#bulk button[data-bulk="confirm-delete"]').click()
    page.wait_for_function("document.querySelectorAll('#list .item').length === 0", timeout=5000)
    remaining = page.evaluate("async () => (await (await import('/src/core/store.js')).listItems()).length")
    check("bulk delete removes the selected items", remaining == 0, remaining)
    check("no browser dialog opened", not dialogs, dialogs)

    # Notion request builder and the missing-permission path.
    notion = page.evaluate(
        """async () => {
          const n = await import('/src/savers/notion.js');
          const item = { title: 'T', url: 'https://a.b/' + 'x'.repeat(2100), sourceUrl: 'https://a.b',
                         type: 'text', savedAt: '2026-01-01T00:00:00Z', text: 'y'.repeat(4500) };
          const body = n.buildPageRequest(item, 'db');
          const saver = n.createNotionSaver({ token: 't', databaseId: '0123456789abcdef0123456789abcdef' });
          return {
            blocks: body.children.map((b) => b.quote.rich_text[0].text.content.length),
            url: body.properties.URL.url,
            ids: [
              n.parseDatabaseId('https://www.notion.so/ws/My-DB-0123456789ABCDEF0123456789abcdef?v=1'),
              n.parseDatabaseId('https://www.notion.so/My-Database-0123456789abcdef0123456789abcdef?v=fedcba98765432100123456789abcdef'),
              n.parseDatabaseId('01234567-89ab-cdef-0123-456789abcdef'),
              n.parseDatabaseId('not an id'),
            ],
            save: await saver.save(item),
          };
        }"""
    )
    check("notion: text split into 2000-char blocks", notion["blocks"] == [2000, 2000, 500], notion["blocks"])
    check("notion: over-long URL dropped", notion["url"] is None)
    expected_id = "0123456789abcdef0123456789abcdef"
    check("notion: database ID parsed from URL or UUID",
          notion["ids"] == [expected_id, expected_id, expected_id, None], notion["ids"])
    check("notion: missing permission is a permanent failure",
          notion["save"]["ok"] is False and notion["save"]["retryable"] is False, notion["save"])
    page.close()

    # Options page loads and shows the sync summary.
    options = context.new_page()
    watch(options, "options")
    options.goto(f"{base}/src/options/options.html")
    options.wait_for_function("document.getElementById('sync-summary').textContent.length > 0", timeout=5000)
    check("options page renders sync summary", "stored locally" in options.locator("#sync-summary").inner_text())
    options.close()


if __name__ == "__main__":
    sys.exit(main())
