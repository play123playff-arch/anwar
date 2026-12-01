export interface DriveUploadedFile {
  id: string;
  name: string;
  mimeType: string;
  downloadUrl: string;
  previewUrl: string;
  thumbnailUrl: string;
}

/**
 * Extracts a Google Drive file ID from common Drive share/view/download URLs.
 */
export function extractDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match /file/d/<id> or /d/<id>
  const pathMatch = trimmed.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,})/);
  if (pathMatch?.[1]) return pathMatch[1];

  // Match ?id=<id> or &id=<id>
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('google.com')) {
      const idParam = parsed.searchParams.get('id');
      if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
        return idParam;
      }
    }
  } catch {
    // not a valid URL
  }

  return null;
}

export function getDriveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${fileId}`;
}

export function getDrivePreviewUrl(url: string): string {
  const id = extractDriveFileId(url);
  if (id) {
    return `https://drive.google.com/file/d/${id}/preview`;
  }
  return url;
}

export function getDriveThumbnailUrl(fileId: string): string {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
}

export function parseGoogleDriveLink(url: string): {
  fileId: string | null;
  downloadUrl: string;
  previewUrl: string;
  thumbnailUrl: string;
} {
  const trimmed = url.trim();
  const fileId = extractDriveFileId(trimmed);
  if (!fileId) {
    return {
      fileId: null,
      downloadUrl: trimmed,
      previewUrl: trimmed,
      thumbnailUrl: '',
    };
  }
  return {
    fileId,
    downloadUrl: getDriveDownloadUrl(fileId),
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    thumbnailUrl: getDriveThumbnailUrl(fileId),
  };
}

/**
 * Uploads a file directly to the user's Google Drive via multipart upload
 * and sets read-only public link permission so readers can view/download
 * directly from Drive without consuming app/server storage.
 */
export async function uploadFileToDrive(
  file: File,
  accessToken: string
): Promise<DriveUploadedFile> {
  const metadata = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', file);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webContentLink,thumbnailLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  if (!uploadRes.ok) {
    const errBody = await uploadRes.text();
    if (uploadRes.status === 401) {
      throw new Error('Google Drive session expired. Please reconnect Google Drive.');
    }
    throw new Error(`Google Drive upload failed (${uploadRes.status}): ${errBody}`);
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
  };

  // Grant public read-only link access so readers can download without sign-in
  const permRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );

  if (!permRes.ok) {
    // Non-fatal if organization restricts anyone-link, still return Drive URLs
    console.warn('Could not set anyone reader permission on Drive file:', await permRes.text());
  }

  return {
    id: uploaded.id,
    name: uploaded.name || file.name,
    mimeType: uploaded.mimeType || file.type,
    downloadUrl: getDriveDownloadUrl(uploaded.id),
    previewUrl: `https://drive.google.com/file/d/${uploaded.id}/preview`,
    thumbnailUrl: getDriveThumbnailUrl(uploaded.id),
  };
}

/**
 * Lists Drive files created/accessible via this app (drive.file scope).
 */
export async function listAppDriveFiles(accessToken: string): Promise<DriveUploadedFile[]> {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?q=trashed%3Dfalse&orderBy=modifiedTime%20desc&pageSize=15&fields=files(id,name,mimeType)',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Google Drive session expired. Please reconnect Google Drive.');
    }
    throw new Error('Could not load files from Google Drive.');
  }
  const data = (await res.json()) as {
    files?: { id: string; name: string; mimeType: string }[];
  };
  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    downloadUrl: getDriveDownloadUrl(f.id),
    previewUrl: `https://drive.google.com/file/d/${f.id}/preview`,
    thumbnailUrl: getDriveThumbnailUrl(f.id),
  }));
}
