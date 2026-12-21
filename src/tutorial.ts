import {text} from './locale.ts'
// Пошаговое обучение: листание кнопками, клавиатурой и свайпом.
const progressKey = text('soyuz.tutorial.slide','soyuz.tutorial.slide.en')

export function initTutorial() {
  const dialog = document.querySelector<HTMLDialogElement>('dialog')!
  const rules = document.querySelector<HTMLElement>('#rules')!
  const slides = [...document.querySelectorAll<HTMLElement>('.tut-slide')]
  const dots = document.querySelector<HTMLElement>('#tut-dots')!
  const count = document.querySelector<HTMLElement>('#tut-count')!
  const prev = document.querySelector<HTMLButtonElement>('#tut-prev')!
  const next = document.querySelector<HTMLButtonElement>('#tut-next')!
  const stage = document.querySelector<HTMLElement>('#tut-stage')!
  let index = 0
  try {
    const saved = localStorage.getItem(progressKey)
    index = Math.max(0, slides.findIndex(slide => slide.dataset.title === saved))
  } catch {
    // Без доступа к хранилищу шаг сохраняется до перезагрузки страницы.
  }

  slides.forEach((slide, i) => {
    const dot = document.createElement('button')
    dot.type = 'button'
    dot.className = 'tut-dot'
    dot.setAttribute('aria-label', `${text('Шаг','Step')} ${i + 1}: ${slide.dataset.title ?? ''}`)
    dot.addEventListener('click', () => go(i))
    dots.append(dot)
  })

  function render() {
    slides.forEach((slide, i) => { slide.hidden = i !== index })
    ;[...dots.children].forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)))
    count.textContent = `${index + 1} / ${slides.length}`
    if (index === 0 && document.activeElement === prev) next.focus({preventScroll:true})
    prev.hidden = index === 0
    const last = index === slides.length - 1
    next.textContent = last ? text('Понятно','Got it') : text('Далее →','Next →')
    next.setAttribute('aria-label', last ? text('Закрыть обучение','Close tutorial') : text('Следующий шаг','Next step'))
    stage.scrollTop = 0
  }
  function go(i: number) {
    const target = Math.max(0, Math.min(slides.length - 1, i))
    if (target === index) return
    index = target
    render()
    try {
      localStorage.setItem(progressKey, slides[index].dataset.title!)
    } catch {
      // Запрет записи не должен мешать листанию.
    }
  }

  prev.addEventListener('click', () => go(index - 1))
  next.addEventListener('click', () => {
    if (index === slides.length - 1) dialog.close()
    else go(index + 1)
  })
  document.addEventListener('keydown', e => {
    if (!dialog.open || rules.hidden || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1) }
    else if (e.key === 'Home') { e.preventDefault(); go(0) }
    else if (e.key === 'End') { e.preventDefault(); go(slides.length - 1) }
  })
  // Горизонтальный свайп по слайду переключает шаги.
  let touch: { id: number, x: number, y: number } | undefined
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY }
  })
  stage.addEventListener('pointerup', e => {
    if (!touch || touch.id !== e.pointerId) return
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y
    touch = undefined
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1))
  })
  stage.addEventListener('pointercancel', () => { touch = undefined })
  render()
}
