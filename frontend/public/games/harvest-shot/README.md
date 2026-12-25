# Harvest Shot

Game học tiếng Anh: bắn đáp án đúng để có xu, mua hạt, trồng cây, đấu boss mở cây ★.
Trang tĩnh Three.js 0.160, chạy trong iframe ở `/shop/play/harvest-shot`.

## Cách chơi

| | Chạm hoặc chuột | Bàn phím |
|---|---|---|
| Vườn | Chạm ô: trống thì trồng, vòng xanh thì tưới, vòng vàng thì thu. Giữ và rê để làm cả luống | Mũi tên chọn ô, Enter để làm, 1 đến 9 chọn hạt, L học bài, B cửa hàng, P tiến độ, M đổi mùa |
| Điền từ | Chạm đáp án | 1 đến 4 |
| Ghép chữ | Chạm từng chữ theo thứ tự | Gõ chữ cái |
| Tạm dừng | Nút góc trái | Esc |

## Dữ liệu và luật tính điểm

Game không tự cộng xu. Nó gửi việc đã làm cho `ShopPlayPage` bằng `postMessage`
(`ready`, `actions`), trang gọi API, rồi trả lại (`init`, `actions-result`).
Máy chủ tính xu, sao, phần thưởng trong `backend/src/services/harvestRules.js`.

Giá hạt và thời gian lớn có ở cả `js/content.js` (để hiển thị) và `harvestRules.js` (để tính).
`backend/test/shop.test.js` báo lỗi nếu hai nơi lệch nhau.

## Tệp

- `index.html`, `style.css`: khung và giao diện
- `js/game.js`: vòng lặp, điều khiển, bài học, boss
- `js/content.js`: màn mặc định, mùa, cây
- `js/world.js`, `js/plants.js`, `js/models.js`: cảnh, cây, mô hình
- `js/audio.js`: âm thanh
- `cover.jpg`: ảnh bìa ở Cửa hàng game

Mô hình: Kenney Nature Kit (CC0), xem `assets/models/LICENSE-Kenney.txt`.
