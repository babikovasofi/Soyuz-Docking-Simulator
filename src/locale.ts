export const english = typeof document !== 'undefined' && document.documentElement.lang === 'en'
export const text = (ru:string,en:string) => english ? en : ru
