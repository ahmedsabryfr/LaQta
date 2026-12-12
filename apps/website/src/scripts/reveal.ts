// Sections marked .rv fade up the first time they scroll into view.
const ob = new IntersectionObserver(
  (es) =>
    es.forEach((e) => {
      if (!e.isIntersecting) return
      e.target.classList.add('vis')
      ob.unobserve(e.target)
    }),
  { threshold: 0.15 },
)
document.querySelectorAll('.rv').forEach((el) => ob.observe(el))
