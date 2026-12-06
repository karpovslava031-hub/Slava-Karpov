import { Timestamp } from 'firebase/firestore';
import { DiscussionTag, LinkCategory, PostCategory } from '../types';

export const CATEGORY_LABELS: Record<PostCategory, string> = {
  article: 'Статьи',
  story: 'Рассказы',
  philosophy: 'Философия и размышления',
};

export const CATEGORY_SHORT_LABELS: Record<PostCategory, string> = {
  article: 'Статья',
  story: 'Рассказ',
  philosophy: 'Философия',
};

export const DISCUSSION_TAG_LABELS: Record<DiscussionTag, string> = {
  thought: 'Мысли',
  question: 'Вопросы',
  books: 'Книги и тексты',
  life: 'Жизнь и наблюдения',
};

export const LINK_CATEGORY_LABELS: Record<LinkCategory, string> = {
  social: 'Социальные сети и каналы',
  contact: 'Связь и переписка',
  project: 'Проекты и ресурсы',
};

const CYRILLIC_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function createSlug(input: string): string {
  const transliterated = input
    .toLowerCase()
    .split('')
    .map((char) => (char in CYRILLIC_MAP ? CYRILLIC_MAP[char] : char))
    .join('');

  const cleaned = transliterated
    .replace(/[^a-z0-9\-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 120);

  return cleaned.length >= 3 ? cleaned : `post-${Date.now()}`;
}

export function estimateReadingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(120, Math.ceil(words / 170)));
}

export function toDate(value: Timestamp | Date | undefined | null): Date {
  if (!value) return new Date();
  if (value instanceof Date) return value;
  if (typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return new Date();
}

export function formatRuDate(value: Timestamp | Date | undefined | null): string {
  const date = toDate(value);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatRuShortDate(value: Timestamp | Date | undefined | null): string {
  const date = toDate(value);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatRuDateTime(value: Timestamp | Date | undefined | null): string {
  const date = toDate(value);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '#';
  if (/^(https?:\/\/|mailto:|\/)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function isValidImageSrc(src: string): boolean {
  if (!src) return false;
  return (
    src.startsWith('/') ||
    src.startsWith('https://') ||
    src.startsWith('http://') ||
    src.startsWith('data:image/')
  );
}

export async function compressImageFile(
  file: File,
  maxWidth = 1100,
  maxChars = 220000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Файл не является корректным изображением.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Ошибка обработки изображения.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxChars && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > 290000) {
          const smaller = document.createElement('canvas');
          smaller.width = Math.round(canvas.width * 0.65);
          smaller.height = Math.round(canvas.height * 0.65);
          const sCtx = smaller.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, smaller.width, smaller.height);
            dataUrl = smaller.toDataURL('image/jpeg', 0.7);
          }
        }

        if (dataUrl.length > 295000) {
          reject(new Error('Изображение слишком велико. Попробуйте выбрать файл меньшего размера.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export type ContentBlock =
  | { type: 'heading'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'image'; src: string; caption: string }
  | { type: 'paragraph'; text: string };

export function parseContentBlocks(raw: string): ContentBlock[] {
  const lines = raw.split(/\r?\n/);
  const blocks: ContentBlock[] = [];
  let paragraphBuffer: string[] = [];

  const flushParagraph = () => {
    const joined = paragraphBuffer.join(' ').trim();
    if (joined) {
      blocks.push({ type: 'paragraph', text: joined });
    }
    paragraphBuffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushParagraph();
      blocks.push({ type: 'heading', text: trimmed.slice(3).trim() });
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushParagraph();
      blocks.push({ type: 'quote', text: trimmed.slice(2).trim() });
      continue;
    }

    const imageMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imageMatch) {
      flushParagraph();
      const caption = imageMatch[1].trim();
      const src = imageMatch[2].trim();
      if (isValidImageSrc(src)) {
        blocks.push({ type: 'image', caption, src });
      }
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  flushParagraph();
  return blocks;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'А';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return 'Ссылка';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function readFileAsDataUrl(file: File, maxBytes = 500000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(
        new Error(
          `Файл «${file.name}» превышает ${Math.round(maxBytes / 1024)} КБ. Для крупных файлов укажите внешнюю ссылку (например, Яндекс Диск или Google Drive).`
        )
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать выбранный файл.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length > 740000) {
        reject(new Error('Файл слишком велик для прямого хранения. Используйте внешнюю ссылку.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

export function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать текстовый файл.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsText(file, 'UTF-8');
  });
}

export function isTextEditableFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.type.startsWith('text/') ||
    /\.(txt|md|markdown|csv|html|htm|json|log)$/i.test(lower)
  );
}

export async function extractFileDraft(file: File): Promise<{
  isText: boolean;
  suggestedTitle: string;
  suggestedExcerpt: string;
  extractedText: string;
}> {
  const baseName = file.name.replace(/\.[^.]+$/, '').trim();
  const suggestedTitle =
    baseName.length >= 3 ? baseName.slice(0, 180) : 'Материал из файла';

  if (!isTextEditableFile(file)) {
    return {
      isText: false,
      suggestedTitle,
      suggestedExcerpt: `Документ «${file.name}» готов к чтению и скачиванию.`,
      extractedText:
        `Документ «${file.name}» прикреплён к этой публикации. Вы можете скачать файл ниже и ознакомиться с полным содержанием.`,
    };
  }

  let raw = (await readTextFile(file)).trim();
  if (/\.html?$/i.test(file.name)) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/html');
    raw = (doc.body?.textContent || raw).trim();
  }

  const normalized = raw.replace(/\n{3,}/g, '\n\n').slice(0, 30000);
  const plain = normalized
    .replace(/^#+\s*/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  const suggestedExcerpt =
    plain.length >= 10
      ? plain.slice(0, 220) + (plain.length > 220 ? '…' : '')
      : 'Материал, загруженный и оформленный из текстового файла.';

  return {
    isText: true,
    suggestedTitle,
    suggestedExcerpt,
    extractedText: normalized,
  };
}


