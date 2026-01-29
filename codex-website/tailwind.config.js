/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        display: [
          "Poppins",
          "Noto Sans KR",
          "Apple SD Gothic Neo",
          "Malgun Gothic",
          "Segoe UI",
          "system-ui",
          "sans-serif",
        ],
        body: [
          "Sora",
          "Noto Sans KR",
          "Apple SD Gothic Neo",
          "Malgun Gothic",
          "Segoe UI",
          "system-ui",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 12px 30px rgba(8, 15, 32, 0.2)",
      },
    },
  },
  plugins: [],
}
