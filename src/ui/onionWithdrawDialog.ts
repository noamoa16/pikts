import { minionColorToString } from "../objects/minion/color";
import type { MinionColor } from "../objects/minion/color";

/** Onion の Minion 数を調整する一時停止ダイアログ。 */
export class OnionWithdrawDialog {
    public readonly element: HTMLDivElement;
    private readonly stored: HTMLInputElement;
    private readonly following: HTMLInputElement;

    constructor(
        color: MinionColor,
        initialStored: number,
        initialFollowing: number,
        private readonly onChange: (stored: number, following: number) => void,
        private readonly onMove: (direction: "up" | "down", pressed: boolean) => void,
    ) {
        const shade = minionColorToString(color);

        // ダイアログ表示中はゲーム画面を少し暗くする
        this.element = document.createElement("div");
        Object.assign(this.element.style, {
            position: "absolute", inset: "0", zIndex: "30", display: "grid",
            placeContent: "center", justifyItems: "center", gap: "10px",
            background: "rgba(0, 0, 0, 0.55)", pointerEvents: "auto",
            touchAction: "none", userSelect: "none",
        } satisfies Partial<CSSStyleDeclaration>);

        this.stored = this.createCountBox(shade, initialStored);
        this.following = this.createCountBox(shade, initialFollowing);
        const buttons = document.createElement("div");
        Object.assign(buttons.style, {
            display: "flex", gap: "8px", alignItems: "center", justifyContent: "center",
        } satisfies Partial<CSSStyleDeclaration>);
        buttons.append(
            this.createArrowButton("W", "up"),
            this.createArrowButton("S", "down"),
        );
        this.element.append(this.stored, buttons, this.following);
    }

    public setValues(stored: number, following: number): void {
        this.stored.value = String(stored);
        this.following.value = String(following);
        this.onChange(stored, following);
    }

    public remove(): void { this.element.remove(); }

    private createCountBox(color: string, value: number): HTMLInputElement {
        const input = document.createElement("input");
        input.type = "text";
        input.readOnly = true;
        input.value = String(value);
        Object.assign(input.style, {
            boxSizing: "border-box", width: "112px", height: "48px", border: "2px solid #222",
            borderRadius: "8px", background: color, color: "#111", textAlign: "center",
            font: "700 24px/1 monospace", pointerEvents: "none", outline: "none",
        } satisfies Partial<CSSStyleDeclaration>);
        return input;
    }

    private createArrowButton(label: string, direction: "up" | "down"): HTMLButtonElement {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-label", `${label} change count`);
        Object.assign(button.style, {
            position: "relative", width: "72px", height: "72px", padding: "0",
            border: "3px solid #111", borderRadius: "2px", boxSizing: "border-box",
            background: "rgba(238, 246, 255, 0.92)", color: "#fff", font: "700 20px sans-serif",
            touchAction: "none", userSelect: "none", cursor: "pointer",
        } satisfies Partial<CSSStyleDeclaration>);
        const key = document.createElement("span");
        key.textContent = label;
        Object.assign(key.style, {
            position: "absolute", inset: "0", display: "grid", placeItems: "center",
            pointerEvents: "none", zIndex: "1",
        } satisfies Partial<CSSStyleDeclaration>);
        const arrow = document.createElement("span");
        Object.assign(arrow.style, {
            position: "absolute", left: "50%", top: "50%", width: "54px", height: "54px",
            transform: "translate(-50%, -50%)", background: "#000", pointerEvents: "none",
            clipPath: direction === "up"
                ? "polygon(50% 0%, 0% 80%, 100% 80%)"
                : "polygon(0% 20%, 100% 20%, 50% 100%)",
        } satisfies Partial<CSSStyleDeclaration>);
        button.textContent = "";
        button.append(arrow, key);
        button.addEventListener("pointerdown", () => { button.style.background = "rgba(214, 226, 242, 0.98)"; });
        const restore = () => { button.style.background = "rgba(238, 246, 255, 0.92)"; };
        button.addEventListener("pointerup", restore);
        button.addEventListener("pointercancel", restore);
        const press = (event: PointerEvent) => {
            event.preventDefault();
            button.setPointerCapture(event.pointerId);
            this.onMove(direction, true);
        };
        const release = () => this.onMove(direction, false);
        button.addEventListener("pointerdown", press);
        button.addEventListener("pointerup", release);
        button.addEventListener("pointercancel", release);
        button.addEventListener("lostpointercapture", release);
        return button;
    }
}
