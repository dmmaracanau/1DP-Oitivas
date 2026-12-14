// Shared global drag-and-drop guard so hover tooltips immediately close
// and remain suppressed across the entire calendar while dragging a card.

type DragListener = (isDragging: boolean) => void;

let globalIsDragging = false;
let lastDragEndTime = 0;
let listenersInitialized = false;
const subscribers = new Set<DragListener>();

const notifySubscribers = (dragging: boolean) => {
  subscribers.forEach((cb) => {
    try {
      cb(dragging);
    } catch {
      // ignore subscriber errors
    }
  });
};

export const setGlobalTooltipDragActive = (active: boolean) => {
  if (active) {
    if (!globalIsDragging) {
      globalIsDragging = true;
      notifySubscribers(true);
    }
  } else {
    lastDragEndTime = Date.now();
    if (globalIsDragging) {
      globalIsDragging = false;
      notifySubscribers(false);
    }
  }
};

export const isGlobalTooltipDragActive = (): boolean => {
  // Include a brief 180ms cooldown after dragend/drop so dropping a card
  // does not immediately pop a tooltip under the cursor.
  return globalIsDragging || Date.now() - lastDragEndTime < 180;
};

const ensureWindowDragListeners = () => {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  window.addEventListener(
    'dragstart',
    () => {
      setGlobalTooltipDragActive(true);
    },
    true
  );

  window.addEventListener(
    'dragend',
    () => {
      setGlobalTooltipDragActive(false);
    },
    true
  );

  window.addEventListener(
    'drop',
    () => {
      setGlobalTooltipDragActive(false);
    },
    true
  );

  window.addEventListener('blur', () => {
    setGlobalTooltipDragActive(false);
  });
};

export const subscribeToGlobalTooltipDrag = (listener: DragListener): (() => void) => {
  ensureWindowDragListeners();
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
};
