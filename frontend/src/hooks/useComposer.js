import { useRef } from "react";

export function useComposer({ maxHeight, value, onChange, onSubmit }) {
  const composerRef = useRef(null);

  const resize = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  };

  const handleChange = (event) => {
    onChange(event.target.value);
    resize(event.target);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit(value);
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent?.isComposing) {
      return;
    }
    const isFinePointer = window.matchMedia?.("(pointer: fine)").matches;
    if (isFinePointer) {
      event.preventDefault();
      onSubmit(value);
    }
  };

  const selectSuggestion = (suggestion) => {
    onChange(suggestion);
    window.requestAnimationFrame(() => {
      if (composerRef.current) {
        composerRef.current.focus();
        resize(composerRef.current);
      }
    });
  };

  return {
    composerRef,
    handleChange,
    handleSubmit,
    handleKeyDown,
    selectSuggestion,
  };
}
