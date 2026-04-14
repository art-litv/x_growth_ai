"use client";

export type PopupPosition = {
  left: number;
  top: number;
  transform: string;
};

function getPopupSide(rect: DOMRect) {
  if (rect.top > 220) {
    return "top";
  }

  if (window.innerWidth - rect.right > 360) {
    return "right";
  }

  if (rect.left > 360) {
    return "left";
  }

  return "bottom";
}

export function getPopupPosition(rect: DOMRect): PopupPosition {
  const side = getPopupSide(rect);
  const gap = 16;
  const popupWidth = 320;

  if (side === "top") {
    return {
      left: Math.min(
        Math.max(rect.left + rect.width / 2 - popupWidth / 2, 16),
        window.innerWidth - popupWidth - 16,
      ),
      top: Math.max(rect.top - gap, 16),
      transform: "translateY(-100%)",
    };
  }

  if (side === "right") {
    return {
      left: Math.min(rect.right + gap, window.innerWidth - popupWidth - 16),
      top: Math.min(
        Math.max(rect.top + rect.height / 2 - 96, 16),
        window.innerHeight - 220,
      ),
      transform: "none",
    };
  }

  if (side === "left") {
    return {
      left: Math.max(rect.left - popupWidth - gap, 16),
      top: Math.min(
        Math.max(rect.top + rect.height / 2 - 96, 16),
        window.innerHeight - 220,
      ),
      transform: "none",
    };
  }

  return {
    left: Math.min(
      Math.max(rect.left + rect.width / 2 - popupWidth / 2, 16),
      window.innerWidth - popupWidth - 16,
    ),
    top: Math.min(rect.bottom + gap, window.innerHeight - 220),
    transform: "none",
  };
}
