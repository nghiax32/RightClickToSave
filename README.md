# RightClickToSave

**English** | [Tiếng Việt](#tiếng-việt)

A Chrome extension to save a selected text, a link, an image or the current page for later, from the right-click menu, without leaving the page. Items are kept in the browser; sending them to Notion is optional.

<img src="docs/images/sidepanel.png" alt="Panel listing saved items with search and filters" width="380">

*The panel: saved items, newest first, each with the page it came from.*

## Usage

Select some text, or point at a link, an image or the page, then right-click and choose **Save for later**. The extension icon shows `✓` for two seconds; nothing else opens.

| Right-click on | Saved |
|---|---|
| Selected text | The text and the page it is on |
| A link | The link; selected text inside the link becomes the title |
| An image | The image address |
| The page | The page |

`Alt+Shift+S` saves the selected text, or the page if nothing is selected. The shortcut can be changed at `chrome://extensions/shortcuts`.

## Reading saved items

Click the extension icon to open the panel. It floats over the right edge of the page without resizing it; click the icon again or **×** to close it. On pages where extensions cannot run, such as `chrome://` pages and the Chrome Web Store, Chrome's side panel opens instead.

- Type in **Search** to find an item by title, text or address.
- **Inbox** shows what is left to read, **Done** what has been read, **All** everything.
- Under each item: ✓ (**Mark done**) moves it out of the inbox, the copy icon copies the title and link, the bin icon deletes it after a confirmation in the panel. On a done item, the arrow icon (**Move to inbox**) moves it back. Hover over an icon to see its name.
- To act on several items at once, click the checkbox icon next to **⋯**, then click items or tick their boxes. The bar at the top marks the selected items done (or moves them back to the inbox) or deletes them; its first checkbox selects every item in the list.

<img src="docs/images/sidepanel-select.png" alt="Panel in select mode with two items selected and the done and delete actions" width="380">

The **⋯** menu exports all items as JSON or Markdown, imports a JSON export, and opens the settings.

<img src="docs/images/sidepanel-menu.png" alt="Panel menu: Export JSON, Export Markdown, Import JSON, Settings" width="380">

Items are stored in the browser and are removed with the extension. Export them to keep a backup or move them to another computer.

## Sending items to Notion (optional)

<img src="docs/images/options.png" alt="Settings page: Notion token, database link, setup steps and sync status" width="600">

1. Create an integration at [notion.so/my-integrations](https://www.notion.so/my-integrations) and copy its token.
2. Create a Notion database with the properties `Name` (title), `URL` (URL), `Source` (URL), `Type` (select), `Status` (select) and `Saved at` (date).
3. In the database, open **⋯ → Connections** and add the integration.
4. Open the settings from the panel (**⋯ → Settings**), tick **Send new items to a Notion database**, paste the token and the database link, then click **Save** and allow access to Notion.
5. Click **Test connection** to check the setup.

From then on, each new item is also added to the database. If Notion cannot be reached, the item is sent later; items that fail are listed on the settings page with a **Retry failed** button.

## Install

The extension is not on the Chrome Web Store yet. To install it from this repository (Chrome 123 or later):

1. Download or clone the repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains `manifest.json`.
4. Pin the extension from the puzzle-piece menu so the `✓` is visible.

---

# Tiếng Việt

Chrome extension để lưu đoạn chữ đang bôi đen, một link, một ảnh hoặc cả trang hiện tại để xem sau, ngay từ menu chuột phải mà không phải rời trang. Item được giữ trong trình duyệt; gửi sang Notion là tuỳ chọn.

<img src="docs/images/sidepanel.png" alt="Panel liệt kê các item đã lưu, có tìm kiếm và bộ lọc" width="380">

*Panel: các item đã lưu, mới nhất ở trên, kèm trang nguồn của từng item.*

## Cách dùng

Bôi đen một đoạn chữ, hoặc trỏ vào một link, một ảnh hay chính trang đang xem, rồi bấm chuột phải và chọn **Save for later**. Icon extension hiện `✓` trong hai giây; không có cửa sổ nào khác mở ra.

| Chuột phải vào | Được lưu |
|---|---|
| Đoạn chữ bôi đen | Đoạn chữ và trang chứa nó |
| Một link | Link; đoạn chữ bôi đen trong link trở thành tiêu đề |
| Một ảnh | Địa chỉ ảnh |
| Trang | Trang hiện tại |

`Alt+Shift+S` lưu đoạn đang bôi đen, hoặc cả trang nếu không bôi đen gì. Có thể đổi phím tắt tại `chrome://extensions/shortcuts`.

## Xem lại item đã lưu

Bấm icon extension để mở panel. Panel nổi đè lên mép phải của trang, không làm trang co lại; bấm icon lần nữa hoặc **×** để đóng. Trên những trang extension không chạy được, như trang `chrome://` và Chrome Web Store, Chrome sẽ mở side panel thay thế.

- Gõ vào ô **Search** để tìm item theo tiêu đề, nội dung hoặc địa chỉ.
- **Inbox** là những gì chưa đọc, **Done** là đã đọc, **All** là tất cả.
- Dưới mỗi item: ✓ (**Mark done**) đưa item ra khỏi inbox, icon copy copy tiêu đề và link, icon thùng rác xoá item sau khi xác nhận ngay trong panel. Với item đã xong, icon mũi tên (**Move to inbox**) đưa item về lại inbox. Rê chuột lên icon để xem tên.
- Để xử lý nhiều item cùng lúc, bấm icon ô tick cạnh **⋯**, rồi bấm vào các item hoặc tick ô của chúng. Thanh ở trên cùng dùng để đánh dấu xong (hoặc đưa về inbox) hay xoá các item đã chọn; ô tick đầu thanh chọn tất cả item trong danh sách.

<img src="docs/images/sidepanel-select.png" alt="Panel ở chế độ chọn, hai item đang được chọn, kèm nút đánh dấu xong và xoá" width="380">

Menu **⋯** dùng để export toàn bộ item ra JSON hoặc Markdown, import lại file JSON đã export, và mở trang settings.

<img src="docs/images/sidepanel-menu.png" alt="Menu của panel: Export JSON, Export Markdown, Import JSON, Settings" width="380">

Item nằm trong trình duyệt và sẽ mất khi gỡ extension. Hãy export để giữ bản backup hoặc chuyển sang máy khác.

## Gửi item sang Notion (tuỳ chọn)

<img src="docs/images/options.png" alt="Trang settings: token Notion, link database, các bước cài đặt và trạng thái sync" width="600">

1. Tạo integration tại [notion.so/my-integrations](https://www.notion.so/my-integrations) và copy token.
2. Tạo database Notion có các property `Name` (title), `URL` (URL), `Source` (URL), `Type` (select), `Status` (select) và `Saved at` (date).
3. Trong database, mở **⋯ → Connections** và thêm integration vừa tạo.
4. Mở settings từ panel (**⋯ → Settings**), tick **Send new items to a Notion database**, dán token và link database, bấm **Save** rồi cho phép truy cập Notion.
5. Bấm **Test connection** để kiểm tra.

Từ đó, mỗi item mới cũng được thêm vào database. Nếu không kết nối được Notion, item sẽ được gửi sau; item gửi lỗi được liệt kê trên trang settings kèm nút **Retry failed**.

## Cài đặt

Extension chưa có trên Chrome Web Store. Để cài từ repository này (Chrome 123 trở lên):

1. Tải hoặc clone repository.
2. Mở `chrome://extensions` và bật **Developer mode**.
3. Bấm **Load unpacked** và chọn thư mục chứa `manifest.json`.
4. Ghim extension từ menu hình mảnh ghép để thấy dấu `✓`.
