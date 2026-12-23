// build ใหม่ทุกครั้งที่แก้ class: npx tailwindcss@3.4.17 -o tailwind.css --minify
const shades = [50,100,200,300,400,500,600,700,800,900,950];
const theme = Object.fromEntries(shades.map(s => [s, `rgb(var(--p-${s}) / <alpha-value>)`]));
module.exports = {
  darkMode: 'class',
  content: ['./*.html', './*.js', '!./tailwind.config.js', './datatables-classes.txt'],
  theme: { extend: {
    fontFamily: { sans: ['Anuphan', 'sans-serif'] },
    colors: { blue: theme, sky: theme, indigo: theme },
  } },
};
