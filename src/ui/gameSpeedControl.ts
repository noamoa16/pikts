import { ToggleControl } from "./toggleControl";

/** Development toggle for changing game speed. */
export class GameSpeedControl {
    private readonly control: ToggleControl;
    public get element(): HTMLLabelElement { return this.control.element; }

    constructor(onChange: (enabled: boolean) => void) {
        this.control = new ToggleControl("Game Speed 2x", onChange);
    }

    public dispose(): void {
        this.control.dispose();
    }
}
