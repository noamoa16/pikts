import { Minion } from "./minion";
import { MinionColor } from "./color";

export class BlueMinion extends Minion {
    public static override readonly DROWN_RESISTANT = true;
    protected static readonly _MINION_COLOR = MinionColor.blue;
}
