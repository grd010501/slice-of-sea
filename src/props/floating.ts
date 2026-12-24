import * as THREE from 'three';

/** 물결을 따라 물체를 오르내리고 기울인다. 무거운 물체처럼 조금 늦게 따라간다. */
export class Floating {
  private y = 0;
  private pitch = 0;
  private roll = 0;

  constructor(private heightAt: (x: number, z: number) => number, private length: number, private width: number) {}

  apply(object: THREE.Object3D, x: number, z: number, yaw: number, dt: number, amount = 1): void {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), L = this.length / 2, W = this.width / 2;
    const bow = this.heightAt(x + fx * L, z + fz * L), stern = this.heightAt(x - fx * L, z - fz * L);
    const port = this.heightAt(x + fz * W, z - fx * W), starboard = this.heightAt(x - fz * W, z + fx * W);
    const k = 1 - Math.exp(-dt * 4);
    this.y += ((bow + stern + port + starboard) / 4 - this.y) * k;
    this.pitch += (Math.atan2(stern - bow, this.length) - this.pitch) * k;
    this.roll += (Math.atan2(port - starboard, this.width) * 0.5 - this.roll) * k;
    object.position.y += this.y * amount;
    object.rotation.x += this.pitch * 0.8 * amount;
    object.rotation.z += this.roll * 0.6 * amount;
  }
}
