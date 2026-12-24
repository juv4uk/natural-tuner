import { describe, expect, it } from 'vitest';
import { microphoneStartErrorMessage } from '../src/core/microphone-error';

describe('microphoneStartErrorMessage', () => {
  it('пояснює, як надати заборонений дозвіл', () => {
    expect(microphoneStartErrorMessage(new DOMException('denied', 'NotAllowedError'))).toBe(
      'Доступ до мікрофона заборонено. Дозволь його для цієї сторінки в налаштуваннях браузера й спробуй ще раз.',
    );
  });

  it('пояснює, що мікрофон не знайдено', () => {
    expect(microphoneStartErrorMessage(new DOMException('device missing', 'NotFoundError'))).toBe(
      'Не знайдено доступного мікрофона. Під’єднай його або перевір налаштування пристроїв і спробуй ще раз.',
    );
  });

  it('пояснює, що пристрій може бути зайнятий', () => {
    expect(microphoneStartErrorMessage(new DOMException('device busy', 'NotReadableError'))).toBe(
      'Мікрофон недоступний: можливо, його використовує інша програма. Закрий її й спробуй ще раз.',
    );
  });

  it('розпізнає ім’я помилки без залежності від realm DOMException', () => {
    expect(microphoneStartErrorMessage({ name: 'NotAllowedError', message: 'denied' })).toContain(
      'Доступ до мікрофона заборонено.',
    );
  });

  it('зберігає корисне повідомлення для інших помилок', () => {
    expect(microphoneStartErrorMessage(new Error('AudioContext не підтримується'))).toBe(
      'AudioContext не підтримується',
    );
  });

  it('не повертає порожній або невідомий текст помилки', () => {
    expect(microphoneStartErrorMessage(new Error(''))).toBe('Не вдалося запустити мікрофон.');
    expect(microphoneStartErrorMessage(null)).toBe('Не вдалося запустити мікрофон.');
  });
});
