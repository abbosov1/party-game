import { SupportedLanguage } from './translations';

export function formatCourse(
  courseVal: string | undefined | null,
  lang: SupportedLanguage
): string {
  if (!courseVal) return '';
  const c = courseVal.trim().toLowerCase();

  if (c.includes('1') || c.includes('первый') || c.includes('first') || c.includes('1st')) {
    return lang === 'en' ? '1st Year' : '1 курс';
  }
  if (c.includes('2') || c.includes('второй') || c.includes('second') || c.includes('2nd')) {
    return lang === 'en' ? '2nd Year' : '2 курс';
  }
  if (c.includes('3') || c.includes('третий') || c.includes('third') || c.includes('3rd')) {
    return lang === 'en' ? '3rd Year' : '3 курс';
  }
  if (c.includes('4') || c.includes('четвертый') || c.includes('fourth') || c.includes('4th')) {
    return lang === 'en' ? '4th Year' : '4 курс';
  }
  if (c.includes('магистр') || c.includes('master')) {
    return lang === 'en' ? "Master's" : 'Магистратура';
  }
  if (c.includes('выпуск') || c.includes('grad') || c.includes('alumni')) {
    return lang === 'en' ? 'Graduate' : 'Выпускник';
  }

  return courseVal;
}
