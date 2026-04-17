# TSP Visualizer - Genetic Algorithm (React + TypeScript)

## 1. Giới thiệu

Đây là ứng dụng web mô phỏng thuật toán **Genetic Algorithm (GA)** để giải bài toán **Traveling Salesman Problem (TSP)**.

Ứng dụng cho phép:
- Tạo các thành phố bằng cách click trực tiếp lên canvas.
- Sinh ngẫu nhiên nhiều thành phố.
- Chạy thuật toán GA theo thời gian thực.
- Quan sát tuyến đường tốt nhất được cải thiện qua từng thế hệ (generation).

Mục tiêu chính của dự án là hỗ trợ học tập, trực quan hóa và trình bày nguyên lý hoạt động của GA trong bài toán tối ưu tổ hợp.

## 2. Công nghệ sử dụng

- React 19
- TypeScript
- Vite
- Tailwind CSS
- HTML5 Canvas (để vẽ thành phố và đường đi)

## 3. Chức năng chính

- **Visualization**:
  - Canvas không gian 2D (mặc định 800x600).
  - Thành phố hiển thị dưới dạng điểm tròn có đánh số.
  - Đường đi là các đoạn thẳng nối các thành phố.
  - Có hiệu ứng chuyển tuyến đường giữa route cũ và route mới theo generation.

- **Điều khiển thuật toán**:
  - Start: bắt đầu tiến hóa.
  - Pause: tạm dừng.
  - Reset: khởi tạo lại quần thể từ bộ thành phố hiện tại.
  - Clear: xóa toàn bộ thành phố.

- **Tùy chỉnh tham số GA**:
  - Population Size
  - Mutation Rate
  - Crossover Rate

- **Dữ liệu thời gian thực**:
  - Generation hiện tại
  - Best Distance (quãng đường tốt nhất đã tìm được)
  - Số lượng thành phố
  - Kích thước quần thể

## 4. Thuật toán Genetic Algorithm trong dự án

### 4.1 Biểu diễn cá thể

Mỗi cá thể là một mảng hoán vị các chỉ số thành phố, ví dụ:

```ts
[0, 3, 1, 2]
```

Mảng này biểu diễn thứ tự đi qua các thành phố.

### 4.2 Hàm khoảng cách và fitness

Khoảng cách Euclid giữa hai thành phố:

\[
d(i,j)=\sqrt{(x_j-x_i)^2+(y_j-y_i)^2}
\]

Tổng quãng đường của một tour:

\[
D=\sum_{k=0}^{n-1} d(c_k, c_{(k+1)\bmod n})
\]

Fitness:

\[
f=\frac{1}{D+\epsilon}
\]

Distance càng nhỏ thì fitness càng lớn.

### 4.3 Chu trình tiến hóa

Mỗi generation thực hiện theo thứ tự:

1. Giữ lại elite (elitism).
2. Chọn cha mẹ bằng **Tournament Selection**.
3. Lai ghép bằng **Ordered Crossover (OX)**.
4. Đột biến bằng **Swap Mutation**.
5. Tạo quần thể mới và cập nhật global best.

## 5. Cấu trúc mã nguồn

```bash
src/
  App.tsx            # Điều phối UI + vòng lặp generation
  CanvasDisplay.tsx  # Vẽ canvas và animation route
  GAEngine.ts        # Lõi thuật toán GA (TypeScript thuần)
  types.ts           # Định nghĩa kiểu dữ liệu Point, Individual, Snapshot
  index.css          # Tailwind + style nền chung
  main.tsx           # Entry point React
```

## 6. Cách cài đặt và chạy

### Yêu cầu

- Node.js >= 18
- npm

### Cài đặt

```bash
npm install
```

### Chạy môi trường phát triển

```bash
npm run dev
```

### Build production

```bash
npm run build
```

### Kiểm tra lint

```bash
npm run lint
```

## 7. Hướng dẫn sử dụng nhanh

1. Click lên canvas để thêm thành phố hoặc bấm **Generate Random Cities**.
2. Chỉnh các tham số Population Size, Mutation Rate, Crossover Rate.
3. Bấm **Start** để bắt đầu GA.
4. Quan sát Generation và Best Distance thay đổi theo thời gian.
5. Dùng **Pause** để dừng tạm thời, **Reset** để chạy lại từ đầu trên cùng bộ thành phố.

## 8. Ý nghĩa học thuật

Dự án thể hiện rõ mối liên hệ giữa:
- **Mô hình dữ liệu bài toán TSP** (city, route, distance)
- **Toán tử di truyền GA** (selection, crossover, mutation)
- **Trực quan hóa tiến hóa** qua animation route theo generation

Nội dung phù hợp để báo cáo môn nhập môn trí tuệ nhân tạo và minh họa cách thuật toán heuristic tìm nghiệm gần tối ưu.

## 9. Định hướng mở rộng

- Thêm biểu đồ hội tụ Best Distance theo thời gian.
- Thêm tùy chọn tốc độ chạy (generation/giây).
- Thử nghiệm thêm các phép lai ghép khác (PMX, CX).
- So sánh GA với Simulated Annealing hoặc Ant Colony Optimization.
