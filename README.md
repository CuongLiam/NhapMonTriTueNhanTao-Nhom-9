# TSP Visualizer (React + TypeScript)

Ứng dụng mô phỏng trực quan 2 bài toán trên cùng một tập thành phố:

- Tối ưu vòng tour TSP bằng **Genetic Algorithm (GA)**
- Tìm đường đi ngắn nhất giữa 2 thành phố bằng **Dijkstra trên K-Nearest Neighbors Graph (KNN Graph)**

Mục tiêu của dự án là học thuật, giúp quan sát rõ cách các thuật toán hoạt động theo thời gian thực.

## 1. Điểm nổi bật

- Vẽ thành phố trực tiếp trên canvas hoặc sinh ngẫu nhiên.
- **Không vẽ route TSP ngay từ đầu**; chỉ bắt đầu có route sau khi bấm `Start`.
- Cập nhật generation liên tục để thấy quá trình tiến hóa của GA.
- Có panel `City-to-City Shortest Path` để truy vấn đường đi giữa 2 city (ví dụ `#9 -> #40`).
- Highlight đường đi truy vấn trực tiếp trên canvas.

## 2. Công nghệ sử dụng

- React 19
- TypeScript
- Vite
- Tailwind CSS
- HTML5 Canvas

## 3. Các thuật toán đã sử dụng

## 3.1. Khoảng cách Euclid

Khoảng cách giữa 2 thành phố:

$$
d(i,j)=\sqrt{(x_j-x_i)^2+(y_j-y_i)^2}
$$

Đây là nền tảng chung cho cả GA và Dijkstra-KNN.

## 3.2. Genetic Algorithm cho TSP

### Biểu diễn cá thể

Mỗi cá thể là một hoán vị chỉ số city, ví dụ:

```ts
[0, 3, 1, 2]
```

### Hàm mục tiêu và fitness

Với route $c_0, c_1, ..., c_{n-1}$:

$$
D=\sum_{k=0}^{n-1} d(c_k, c_{(k+1)\bmod n})
$$

$$
f=\frac{1}{D+\epsilon}
$$

Trong đó $D$ là tổng quãng đường vòng kín; $D$ càng nhỏ thì fitness càng tốt.

### Chu trình tiến hóa mỗi generation

1. Sắp xếp population theo distance tăng dần.
2. Giữ elitism (top cá thể tốt nhất) sang thế hệ mới.
3. Chọn cha mẹ bằng **Tournament Selection**.
4. Lai ghép bằng **Ordered Crossover (OX)**.
5. Đột biến bằng **Swap Mutation**.
6. Tính lại distance/fitness và cập nhật global best.

## 3.3. Dijkstra trên KNN Graph (City-to-City)

Để truy vấn đường đi giữa 2 city, dự án không đi trên full graph mà dùng **KNN Graph**:

1. Với mỗi city, nối cạnh đến $k$ city gần nhất (hiện tại dùng $k=5$, hoặc nhỏ hơn nếu số city ít).
2. Chạy **Dijkstra** từ city nguồn đến city đích.
3. Trả về:
- `path`: dãy city theo thứ tự đi qua
- `distance`: tổng quãng đường
- `hops`: số cạnh đi qua

Ý nghĩa: KNN Graph tạo bài toán đường đi nhiều chặng (multi-hop) thực tế hơn, thay vì luôn ưu tiên nối thẳng 2 điểm.

## 4. Luồng hoạt động UI

1. Người dùng thêm city (click canvas) hoặc `Generate Random Cities`.
2. App reset trạng thái GA về rỗng (chưa có route).
3. Bấm `Start` để khởi tạo population và bắt đầu tiến hóa.
4. Canvas hiển thị route tốt nhất và cập nhật theo generation.
5. Người dùng chọn `From` và `To` ở panel City-to-City, bấm `Find Path` để hiện kết quả Dijkstra-KNN.

## 5. Cấu trúc mã nguồn

```bash
src/
  App.tsx              # Điều phối state, GA loop, điều khiển UI
  GAEngine.ts          # Lõi GA (selection/crossover/mutation/evaluation)
  CanvasDisplay.tsx    # Vẽ city, TSP route, path highlight
  CityToCityPath.tsx   # Dijkstra-KNN cho truy vấn city-to-city
  types.ts             # Các type chính (Point, Individual, Snapshot...)
  index.css            # Tailwind + global styles
  main.tsx             # Entry point
  TspSolver.jsx        # File tham khảo giao diện/ý tưởng nâng cao
```

## 6. Cài đặt và chạy

Yêu cầu:

- Node.js >= 18
- npm

Chạy local:

```bash
npm install
npm run dev
```

Build production:

```bash
npm run build
```

Lint:

```bash
npm run lint
```

## 7. Hướng dẫn demo nhanh

1. Bấm `Generate Random Cities` (ví dụ 24 city).
2. Bấm `Start` để chạy GA, quan sát `Generation` và `Best Distance`.
3. Bấm `Pause` nếu cần dừng.
4. Ở panel `City-to-City Shortest Path`, chọn `From = #9`, `To = #40` (nếu có đủ city), bấm `Find Path`.
5. Quan sát thông tin `Distance`, `Hops`, `Route` và đường highlight trên canvas.

## 8. Gợi ý cấu hình GA

- Bài toán nhỏ (10-20 city):
  - Population: 60-120
  - Mutation Rate: 0.03-0.08
- Bài toán vừa (30-60 city):
  - Population: 120-250
  - Mutation Rate: 0.05-0.12

Lưu ý thực nghiệm: population lớn tăng chất lượng nghiệm nhưng sẽ tốn thời gian hơn.

## 9. Hạn chế hiện tại

- Chưa có Web Worker cho tính toán nền khi số city rất lớn.
- Chưa có biểu đồ convergence theo thời gian.
- KNN dùng k cố định (chưa có UI chỉnh k).

## 10. Hướng phát triển tiếp

- Thêm biểu đồ `best distance vs generation`.
- Cho phép đổi thuật toán pathfinder (A*, BFS trên graph rời rạc).
- So sánh nhiều phép lai TSP (OX, PMX, CX) cùng một bộ city.
- Tách engine chạy trên Web Worker để tăng mượt UI ở population lớn.
