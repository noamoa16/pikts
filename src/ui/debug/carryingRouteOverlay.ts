import { Color3, CreateLines, type Scene } from "#vendor/babylon";
import type { Entity } from "../../objects/entity";
import { MinionColor, minionColorToColor3 } from "../../objects/minion/color";
import { Carriable, CarriableState } from "../../objects/carriable/carriable";

/** Development-only visualization of the grid routes used by carried objects. */
export class CarryingRouteOverlay {
    private readonly lines = new Map<Carriable, ReturnType<typeof CreateLines>>();

    constructor(private readonly scene: Scene) {}

    public update(objects: readonly Entity[]): void {
        const carried = objects.filter((object): object is Carriable =>
            object instanceof Carriable && object.state === CarriableState.carried,
        );
        const active = new Set(carried);

        for (const [carriable, line] of this.lines) {
            if (active.has(carriable)) continue;
            line.dispose();
            this.lines.delete(carriable);
        }

        for (const carriable of carried) {
            const points = carriable.getCarryingRoutePoints();
            if (!points || points.length < 2) {
                this.lines.get(carriable)?.dispose();
                this.lines.delete(carriable);
                continue;
            }

            const color = getRouteColor(carriable.getMostCommonCarrierColor());
            const line = this.lines.get(carriable);
            if (line) {
                CreateLines(`carrying-route-${carriable.id}`, { points, instance: line }, this.scene);
                line.color = color;
            } else {
                const newLine = CreateLines(
                    `carrying-route-${carriable.id}`,
                    { points, updatable: true },
                    this.scene,
                );
                newLine.color = color;
                newLine.isPickable = false;
                this.lines.set(carriable, newLine);
            }
        }
    }

    public remove(): void {
        for (const line of this.lines.values()) line.dispose();
        this.lines.clear();
    }
}

function getRouteColor(color: MinionColor | null): Color3 {
    return minionColorToColor3(color ?? MinionColor.red);
}
