import { Vector3 } from "#vendor/babylon";
import { clamp } from "../../core/math";
import { RectangularPrism, Sphere } from "../figure";
import { IFigureImpl } from "./figureImpl";
import { findFirstContactDistance } from "./piecewiseQuadratic";

export class Sphere2RectPrism implements IFigureImpl {
    constructor(private sphere: Sphere, private rectPrism: RectangularPrism){}
    public intersects(): boolean{
        const center = this.rectPrism.center.subtract(this.sphere.center);
        
        // 立方体の各軸に対する境界
        const minX = center.x - this.rectPrism.edgeLengths.x / 2;
        const maxX = center.x + this.rectPrism.edgeLengths.x / 2;
        const minY = center.y - this.rectPrism.edgeLengths.y / 2;
        const maxY = center.y + this.rectPrism.edgeLengths.y / 2;
        const minZ = center.z - this.rectPrism.edgeLengths.z / 2;
        const maxZ = center.z + this.rectPrism.edgeLengths.z / 2;

        // 直方体内で球に最も近い点
        const closest = new Vector3(
            clamp(0, minX, maxX),
            clamp(0, minY, maxY),
            clamp(0, minZ, maxZ),
        );

        // 球の中心とその最短点間距離（平方）
        const distanceSq = closest.lengthSquared();

        // 球の半径平方と比較して交差判定
        return distanceSq <
            (this.sphere.radius - Number.EPSILON) *
            (this.sphere.radius - Number.EPSILON);
    }

    /** 重複を解消するためにどれだけ上に動けばいいか */
    public resolveOverlapUpDistance(): number {
        if (!this.intersects()) return 0;

        const center = this.sphere.center.subtract(this.rectPrism.center);
        const edgeLengths = this.rectPrism.edgeLengths;
        const dx = Math.max(Math.abs(center.x) - edgeLengths.x / 2, 0);
        const dy = Math.max(Math.abs(center.y) - edgeLengths.y / 2, 0);
        const radiusSq = this.sphere.radius * this.sphere.radius;
        const horizontalDistanceSq = dx * dx + dy * dy;
        const verticalRadius = Math.sqrt(Math.max(0, radiusSq - horizontalDistanceSq));
        const top = this.rectPrism.center.z + edgeLengths.z / 2;

        // Tangency is treated as non-intersecting, so add a small tolerance.
        return Math.max(0, top + verticalRadius - this.sphere.center.z + 1e-6);
    }

    public space(_dir: Vector3): number{
        // 既に衝突している
        if(this.intersects()) return 0;

        // 球の中心が原点に来るようにずらす
        const min = [ // 立方体の面 (小さい方の座標)
            this.rectPrism.center.x - this.sphere.center.x - this.rectPrism.edgeLengths.x / 2,
            this.rectPrism.center.y - this.sphere.center.y - this.rectPrism.edgeLengths.y / 2,
            this.rectPrism.center.z - this.sphere.center.z - this.rectPrism.edgeLengths.z / 2,
        ];
        const max = [ // 立方体の面 (大きい方の座標)
            this.rectPrism.center.x - this.sphere.center.x + this.rectPrism.edgeLengths.x / 2,
            this.rectPrism.center.y - this.sphere.center.y + this.rectPrism.edgeLengths.y / 2,
            this.rectPrism.center.z - this.sphere.center.z + this.rectPrism.edgeLengths.z / 2,
        ];
        const dir = _dir.clone().normalize();
        const u = [dir.x, dir.y, dir.z];
        const r = this.sphere.radius;

        // 球の中心が、各軸の min/max を通過する時刻で区間を分割する
        // (区間ごとに距離関数が変わる)
        const ts = [0];
        for (let i = 0; i < 3; i++) {
            if (u[i] === 0) continue;
            for (const x of [min[i], max[i]]) {
                const t = x / u[i];
                if (t > 0) ts.push(t);
            }
        }
        ts.sort((a, b) => a - b);

        // 各区間では AABB までの距離^2 が二次関数になる
        return findFirstContactDistance(ts, mid => {
            // 区間の代表座標を計算する用のサンプル時刻
            // q：立方体の座標 (衝突点)
            // u: 移動ベクトル
            // |u * t - q|^2 - r^2 = At^2 + 2Bt + C
            let A = 0, B = 0, C = -r * r;
            for (let i = 0; i < 3; i++) {
                const x = u[i] * mid;
                if (x < min[i]) {
                    const q = min[i];
                    A += u[i] * u[i];
                    B += -q * u[i];
                    C += q * q;
                } else if (x > max[i]) {
                    const q = max[i];
                    A += u[i] * u[i];
                    B += -q * u[i];
                    C += q * q;
                }
            }

            return { a: A, b: B, c: C };
        });
    }
}
