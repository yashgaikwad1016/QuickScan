/**
 * Formats a byte number to a human-readable string
 */
export function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Returns an emoji symbol corresponding to a file mime type
 */
export function getFileIcon(mimeType) {
  if (!mimeType) return '📄';
  if (mimeType.startsWith('image/')) return '🖼️';
  if (mimeType.startsWith('video/')) return '🎥';
  if (mimeType.startsWith('audio/')) return '🎵';
  if (mimeType.startsWith('text/')) return '📝';
  if (mimeType.includes('pdf')) return '📕';
  if (mimeType.includes('zip') || mimeType.includes('compressed') || mimeType.includes('tar')) return '📦';
  return '📄';
}

export class DropZone {
  /**
   * @param {HTMLDivElement} dropzoneEl - The container representing the active drop target
   * @param {HTMLInputElement} fileInputEl - The hidden file input element
   * @param {HTMLDivElement} fileListEl - Container to render selected files in
   */
  constructor(dropzoneEl, fileInputEl, fileListEl) {
    this.dropzone = dropzoneEl;
    this.fileInput = fileInputEl;
    this.fileList = fileListEl;
    this.queue = [];
    
    // Callbacks
    this.onQueueChanged = null; // (queue)

    this.init();
  }

  init() {
    // Dropzone click triggers input click
    this.dropzone.addEventListener('click', () => {
      this.fileInput.click();
    });

    // File input changes
    this.fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        this.addFiles(Array.from(e.target.files));
        // Reset input value so same file can be chosen again if removed
        this.fileInput.value = '';
      }
    });

    // Drag-drop events
    const preventDefaults = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      this.dropzone.addEventListener(eventName, preventDefaults, false);
    });

    ['dragenter', 'dragover'].forEach(eventName => {
      this.dropzone.addEventListener(eventName, () => {
        this.dropzone.classList.add('dragover');
      }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      this.dropzone.addEventListener(eventName, () => {
        this.dropzone.classList.remove('dragover');
      }, false);
    });

    this.dropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files.length > 0) {
        this.addFiles(Array.from(files));
      }
    });
  }

  /**
   * Adds files to the queue and updates UI
   */
  addFiles(files) {
    files.forEach(file => {
      // Prevent duplicates by checking name and size
      const isDuplicate = this.queue.some(f => f.name === file.name && f.size === file.size);
      if (!isDuplicate) {
        this.queue.push(file);
      }
    });

    this.render();
    if (this.onQueueChanged) {
      this.onQueueChanged(this.queue);
    }
  }

  /**
   * Removes a file by index
   */
  removeFile(index) {
    this.queue.splice(index, 1);
    this.render();
    if (this.onQueueChanged) {
      this.onQueueChanged(this.queue);
    }
  }

  /**
   * Empties the queue completely
   */
  clear() {
    this.queue = [];
    this.render();
    if (this.onQueueChanged) {
      this.onQueueChanged(this.queue);
    }
  }

  /**
   * Renders the queued files list in the UI
   */
  render() {
    if (!this.fileList) return;
    this.fileList.innerHTML = '';

    if (this.queue.length === 0) {
      this.fileList.innerHTML = '<div class="file-details" style="text-align: center; color: var(--text-muted); font-size: 0.875rem;">No files queued yet</div>';
      return;
    }

    this.queue.forEach((file, index) => {
      const item = document.createElement('div');
      item.className = 'file-item';

      const info = document.createElement('div');
      info.className = 'file-info';

      const typeIcon = document.createElement('div');
      typeIcon.className = 'file-type-icon';
      typeIcon.innerText = getFileIcon(file.type);

      const details = document.createElement('div');
      details.className = 'file-details';

      const name = document.createElement('div');
      name.className = 'file-name';
      name.innerText = file.name;
      name.title = file.name;

      const size = document.createElement('div');
      size.className = 'file-size';
      size.innerText = formatBytes(file.size);

      details.appendChild(name);
      details.appendChild(size);
      info.appendChild(typeIcon);
      info.appendChild(details);

      const removeBtn = document.createElement('button');
      removeBtn.className = 'file-action-btn';
      removeBtn.innerHTML = `✕`;
      removeBtn.title = 'Remove file';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.removeFile(index);
      });

      item.appendChild(info);
      item.appendChild(removeBtn);
      this.fileList.appendChild(item);
    });
  }
}
