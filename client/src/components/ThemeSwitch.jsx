import { Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { getTheme, setTheme } from "../utils/theme.js";

const THEMES = [
  { id: "system", label: "System", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

export default function ThemeSwitch() {
  const [selectedTheme, setSelectedTheme] = useState(getTheme);

  function handleSelectTheme(theme) {
    setTheme(theme);
    setSelectedTheme(theme);
  }

  return (
    <div
      role="group"
      aria-label="Theme"
      className="grid grid-cols-3 gap-0.5 p-[3px] rounded-full bg-hover"
    >
      {THEMES.map(({ id, label, icon: Icon }) => {
        const isActive = selectedTheme === id;

        return (
          <button
            key={id}
            type="button"
            onClick={() => handleSelectTheme(id)}
            aria-pressed={isActive}
            className={`flex items-center justify-center gap-1.5 h-7 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              isActive ? "bg-raised text-ink" : "text-ink-muted hover:text-ink"
            }`}
          >
            <Icon size={13} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
