(() => {
  'use strict';

  const MAX_CANVAS_SIZE = 16384;
  const ACCEPTED_TYPES = ['image/jpeg', 'image/png'];

  // DOM要素
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const selectBtn = document.getElementById('selectBtn');
  const qualitySlider = document.getElementById('qualitySlider');
  const qualityValue = document.getElementById('qualityValue');
  const resultsSection = document.getElementById('resultsSection');
  const resultsList = document.getElementById('resultsList');
  const downloadAllBtn = document.getElementById('downloadAllBtn');
  const clearBtn = document.getElementById('clearBtn');
  const browserWarning = document.getElementById('browserWarning');

  // 変換結果を保持
  let convertedFiles = [];

  // WebP対応チェック
  function checkWebPSupport() {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  }

  if (!checkWebPSupport()) {
    browserWarning.classList.remove('hidden');
    dropZone.style.pointerEvents = 'none';
    dropZone.style.opacity = '0.5';
    return;
  }

  // ファイルサイズのフォーマット
  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  // 拡張子をwebpに変更
  function toWebPName(filename) {
    return filename.replace(/\.(jpe?g|png)$/i, '.webp');
  }

  // 画像をWebPに変換
  function convertToWebP(file, quality) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(url);

        let w = img.naturalWidth;
        let h = img.naturalHeight;

        // Canvas上限チェック — 超過時は比率を維持して縮小
        if (w > MAX_CANVAS_SIZE || h > MAX_CANVAS_SIZE) {
          const scale = Math.min(MAX_CANVAS_SIZE / w, MAX_CANVAS_SIZE / h);
          w = Math.floor(w * scale);
          h = Math.floor(h * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext('2d');
        // 透過PNGのために背景を透明にする
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('WebPへの変換に失敗しました'));
            }
          },
          'image/webp',
          quality / 100
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('画像の読み込みに失敗しました'));
      };

      img.src = url;
    });
  }

  // 結果カードを作成
  function createResultCard(file, index) {
    const card = document.createElement('div');
    card.className = 'result-card converting';
    card.dataset.index = index;

    // サムネイル
    const thumb = document.createElement('img');
    thumb.className = 'result-thumb';
    thumb.src = URL.createObjectURL(file);
    thumb.alt = file.name;

    // 情報
    const info = document.createElement('div');
    info.className = 'result-info';

    const name = document.createElement('div');
    name.className = 'result-name';
    name.textContent = file.name;
    name.title = file.name;

    const sizes = document.createElement('div');
    sizes.className = 'result-sizes';
    sizes.textContent = formatSize(file.size);

    info.appendChild(name);
    info.appendChild(sizes);

    // アクション (空のプレースホルダー)
    const actions = document.createElement('div');
    actions.className = 'result-actions';

    card.appendChild(thumb);
    card.appendChild(info);
    card.appendChild(actions);

    return card;
  }

  // 結果カードを更新（変換完了時）
  function updateResultCard(card, originalSize, blob) {
    card.classList.remove('converting');

    const sizes = card.querySelector('.result-sizes');
    const actions = card.querySelector('.result-actions');

    const convertedSize = blob.size;
    const reduction = ((1 - convertedSize / originalSize) * 100).toFixed(1);

    // サイズ表示
    sizes.innerHTML = '';
    sizes.textContent = formatSize(originalSize) + ' ';

    const arrow = document.createElement('span');
    arrow.className = 'result-arrow';
    arrow.textContent = ' → ';
    sizes.appendChild(arrow);

    const newSize = document.createTextNode(' ' + formatSize(convertedSize) + ' ');
    sizes.appendChild(newSize);

    const badge = document.createElement('span');
    badge.className = 'result-reduction';
    if (reduction > 30) {
      badge.classList.add('reduction-good');
    } else if (reduction > 0) {
      badge.classList.add('reduction-ok');
    } else {
      badge.classList.add('reduction-bad');
    }
    badge.textContent = (reduction > 0 ? '-' : '+') + Math.abs(reduction) + '%';
    sizes.appendChild(badge);

    // ダウンロードボタン
    const dlBtn = document.createElement('button');
    dlBtn.className = 'btn btn-download';
    dlBtn.textContent = 'DL';

    const blobUrl = URL.createObjectURL(blob);
    dlBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = toWebPName(card.querySelector('.result-name').textContent);
      a.click();
    });

    actions.appendChild(dlBtn);
  }

  // ファイルを処理
  async function processFiles(files) {
    const validFiles = Array.from(files).filter(f => ACCEPTED_TYPES.includes(f.type));

    if (validFiles.length === 0) {
      alert('JPEG または PNG ファイルを選択してください。');
      return;
    }

    resultsSection.classList.remove('hidden');
    const quality = parseInt(qualitySlider.value, 10);

    // 逐次処理（メモリ対策）
    for (const file of validFiles) {
      const index = convertedFiles.length;
      const card = createResultCard(file, index);
      resultsList.appendChild(card);

      // プレースホルダーを追加
      convertedFiles.push(null);

      try {
        const blob = await convertToWebP(file, quality);
        convertedFiles[index] = {
          name: toWebPName(file.name),
          blob: blob
        };
        updateResultCard(card, file.size, blob);
      } catch (err) {
        card.classList.remove('converting');
        const sizes = card.querySelector('.result-sizes');
        sizes.innerHTML = '<span style="color: var(--danger);">変換失敗: ' + err.message + '</span>';
      }
    }

    updateDownloadAllButton();
  }

  // 一括ダウンロードボタンの状態更新
  function updateDownloadAllButton() {
    const validFiles = convertedFiles.filter(f => f !== null);
    downloadAllBtn.disabled = validFiles.length === 0;
  }

  // 一括ZIPダウンロード
  async function downloadAll() {
    const validFiles = convertedFiles.filter(f => f !== null);
    if (validFiles.length === 0) return;

    // 1ファイルだけならZIPにせず直接ダウンロード
    if (validFiles.length === 1) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(validFiles[0].blob);
      a.download = validFiles[0].name;
      a.click();
      return;
    }

    if (typeof JSZip === 'undefined') {
      alert('ZIPライブラリの読み込みに失敗しました。個別にダウンロードしてください。');
      return;
    }

    downloadAllBtn.disabled = true;
    downloadAllBtn.textContent = 'ZIP作成中...';

    try {
      const zip = new JSZip();
      for (const file of validFiles) {
        zip.file(file.name, file.blob);
      }
      const content = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(content);
      a.download = 'webp-images.zip';
      a.click();
    } catch (err) {
      alert('ZIPの作成に失敗しました: ' + err.message);
    } finally {
      downloadAllBtn.textContent = '一括ダウンロード (ZIP)';
      downloadAllBtn.disabled = false;
    }
  }

  // クリア
  function clearResults() {
    convertedFiles = [];
    resultsList.innerHTML = '';
    resultsSection.classList.add('hidden');
  }

  // --- イベントリスナー ---

  // ファイル選択ボタン
  selectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  // ドロップゾーンクリック
  dropZone.addEventListener('click', () => {
    fileInput.click();
  });

  // ファイル選択
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      processFiles(fileInput.files);
      fileInput.value = '';
    }
  });

  // ドラッグ&ドロップ
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  });

  // 品質スライダー
  qualitySlider.addEventListener('input', () => {
    qualityValue.textContent = qualitySlider.value + '%';
  });

  // 一括ダウンロード
  downloadAllBtn.addEventListener('click', downloadAll);

  // クリア
  clearBtn.addEventListener('click', clearResults);
})();
