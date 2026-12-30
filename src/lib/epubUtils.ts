import ePub from 'epubjs';

export interface ParsedEpubResult {
  title: string;
  author: string;
  coverDataUrl: string | null;
  coverBlob: Blob | null;
  buffer: ArrayBuffer;
}

async function compressCover(
  blob: Blob,
  maxWidth = 360
): Promise<{ dataUrl: string; blob: Blob }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ dataUrl: '', blob });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.toBlob(
          (compressed) => {
            URL.revokeObjectURL(objectUrl);
            resolve({ dataUrl, blob: compressed ?? blob });
          },
          'image/jpeg',
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ dataUrl: '', blob });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ dataUrl: '', blob });
    };
    img.src = objectUrl;
  });
}

export async function parseEpubFile(file: File): Promise<ParsedEpubResult> {
  const buffer = await file.arrayBuffer();
  const book = ePub(buffer.slice(0));

  try {
    await book.ready;
    const metadata = await book.loaded.metadata;

    const fallbackTitle = file.name.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim();
    const title = metadata?.title?.trim() || fallbackTitle || 'Livro sem título';
    const author = metadata?.creator?.trim() || 'Autor desconhecido';

    let coverDataUrl: string | null = null;
    let coverBlob: Blob | null = null;

    try {
      const coverObjectUrl = await book.coverUrl();
      if (coverObjectUrl) {
        const response = await fetch(coverObjectUrl);
        if (response.ok) {
          const rawBlob = await response.blob();
          const compressed = await compressCover(rawBlob);
          coverDataUrl = compressed.dataUrl || null;
          coverBlob = compressed.blob;
        }
      }
    } catch {
      coverDataUrl = null;
      coverBlob = null;
    }

    return { title, author, coverDataUrl, coverBlob, buffer };
  } finally {
    try {
      book.destroy();
    } catch {
      // ignora erro de cleanup
    }
  }
}