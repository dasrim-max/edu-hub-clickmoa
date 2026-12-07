/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#3A3A3A',
        canvas: '#FFF8ED',
        accent: '#2FA9E0',
        accent2: '#FFB020',
        line: '#F0DFC0',
        kidBlue: '#5EC2F0',
        kidGreen: '#7AD79A',
        kidYellow: '#FFD34D',
        kidPink: '#FF8FB3',
        kidPurple: '#B49CF0',
      },
      fontFamily: {
        display: ['"Jua"', '"Pretendard Variable"', 'Pretendard', 'system-ui', 'sans-serif'],
        body: ['"Noto Sans KR"', '"Pretendard Variable"', 'Pretendard', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
}
