'use strict';

// One decoded frame supplies both views, including when the user seeks or rotates the screen.
function attachPairedSurface(video, canvas, options) {
  const context = canvas.getContext('2d', {alpha: false});
  if (!context) return false;

  const poster = new Image();
  let visible = false;
  let pending = null;
  const videoCallbacks = typeof video.requestVideoFrameCallback === 'function';
  function cancel() {
    if (pending === null) return;
    if (videoCallbacks) video.cancelVideoFrameCallback(pending);
    else cancelAnimationFrame(pending);
    pending = null;
  }
  function paint() {
    if (!visible) return;
    const showPoster = video.paused && video.currentTime === 0 && poster.naturalWidth > 0;
    const useVideo = !showPoster && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    const image = useVideo ? video : poster;
    const width = useVideo ? video.videoWidth : poster.naturalWidth;
    const height = useVideo ? video.videoHeight : poster.naturalHeight;
    if (!width || !height) return;

    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    if (!cssWidth || !cssHeight) return;
    const density = Math.min(window.devicePixelRatio || 1, 1.5, 2400 / Math.max(cssWidth, cssHeight));
    const w = Math.round(cssWidth * density);
    const h = Math.round(cssHeight * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const stack = options.stacked();
    const midX = Math.round(w / 2);
    const midY = Math.round(h / 2);
    const panes = stack
      ? [[0, 0, w, midY], [0, midY, w, h - midY]]
      : [[0, 0, midX, h], [midX, 0, w - midX, h]];
    const split = Math.round(width * options.split);
    const centers = options.centers(useVideo ? video.currentTime : options.posterTime);
    for (let i = 0; i < 2; i++) {
      const sourceW = i === 0 ? split : width - split;
      const sourceX = i === 0 ? 0 : split;
      const [x, y, paneW, paneH] = panes[i];
      const scale = Math.max(paneW / sourceW, paneH / height);
      const cropW = Math.min(sourceW, paneW / scale);
      const cropH = Math.min(height, paneH / scale);
      const [cx, cy] = centers[i];
      const left = Math.max(0, Math.min(sourceW - cropW, cx * sourceW - cropW / 2));
      const top = Math.max(0, Math.min(height - cropH, cy * height - cropH / 2));
      context.drawImage(image, sourceX + left, top, cropW, cropH, x, y, paneW, paneH);
    }
    canvas.classList.add('painted');
  }
  function schedule() {
    if (pending !== null || !visible || video.paused || video.ended) return;
    const next = () => {
      pending = null;
      paint();
      schedule();
    };
    pending = videoCallbacks ? video.requestVideoFrameCallback(next) : requestAnimationFrame(next);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      if (!poster.getAttribute('src')) poster.src = video.poster;
      paint();
      schedule();
    } else cancel();
  }, {rootMargin: '80px 0px'});
  poster.onload = paint;
  observer.observe(canvas);
  new ResizeObserver(paint).observe(canvas);
  for (const event of ['loadeddata', 'seeked', 'timeupdate']) video.addEventListener(event, paint);
  for (const event of ['playing', 'play']) video.addEventListener(event, schedule);
  for (const event of ['pause', 'ended']) video.addEventListener(event, () => {cancel(); paint()});
  return true;
}
