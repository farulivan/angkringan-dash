import { Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';
import { mistTexture } from './materials';

/** A lamp or a fire in the mist: it colours the mist close by, and has a halo in it. */
export interface MistLamp {
  at: THREE.Vector3;
  color: THREE.ColorRepresentation;
  /** How far its light carries, in metres. */
  reach: number;
  bright: number;
  /** How much of its light is on right now. Left out, it's always on. */
  lit?: () => number;
}

/**
 * Mist lying over a clearing and standing deeper among the trees behind it. Each pixel works out how
 * far its line of sight runs through the mist before it meets something, so trunks and table legs
 * sink into it softly. In the clearing it stays under the tabletops: no dish or face is ever behind
 * it. Round the first lamp, a fire, the air is dry.
 */
export class GroundMist extends Effect {
  private readonly toWorld = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly clock = new THREE.Uniform(0);
  private readonly tints: THREE.Color[];
  private camera?: THREE.Camera;

  constructor(
    private readonly lamps: readonly MistLamp[],
    color: THREE.ColorRepresentation,
  ) {
    super('GroundMist', FRAGMENT, { attributes: EffectAttribute.DEPTH, defines: new Map([['LAMPS', String(lamps.length)]]) });
    this.tints = lamps.map(() => new THREE.Color());
    const values = {
      toWorld: this.toWorld,
      eye: this.eye,
      cloud: mistTexture(),
      veil: new THREE.Color(color),
      lamps: lamps.map(({ at, reach }) => new THREE.Vector4(at.x, at.y, at.z, 1 / reach)),
      tints: this.tints,
    };
    for (const [name, value] of Object.entries(values)) this.uniforms.set(name, new THREE.Uniform(value));
    this.uniforms.set('clock', this.clock);
  }

  override set mainCamera(camera: THREE.Camera) {
    this.camera = camera;
  }

  override update() {
    const { camera } = this;
    if (!camera) return;
    this.toWorld.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.lamps.forEach(({ color, bright, lit }, i) => this.tints[i].set(color).multiplyScalar(bright * (lit?.() ?? 1)));
  }

  /** `now` in seconds. */
  drift(now: number) {
    this.clock.value = now;
  }
}

const FRAGMENT = `
uniform mat4 toWorld;
uniform vec3 eye;
uniform sampler2D cloud;
uniform float clock;
uniform vec3 veil;
uniform vec4 lamps[ LAMPS ];
uniform vec3 tints[ LAMPS ];
#define STEPS 4.0

// How high the mist stands over a spot on the floor, as a share of how high it gets.
float heap( const in vec2 p ) {
  vec2 drift = clock * vec2( 0.009, -0.006 );
  float n = texture2D( cloud, p * 0.085 + drift ).r * 0.6 + texture2D( cloud, p * 0.21 - drift * 1.9 ).r * 0.4;
  vec2 fire = p - lamps[ 0 ].xz;
  // Past the edge of the ridge, which runs along x, it thins out into the valley.
  return smoothstep( 0.12, 0.62, n ) * ( 1.0 - 0.8 * exp( - dot( fire, fire ) / 4.4 ) ) * smoothstep( -6.8, -4.4, p.x );
}

void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  vec4 p = toWorld * vec4( vec3( uv, depth ) * 2.0 - 1.0, 1.0 );
  vec3 sight = p.xyz / p.w - eye;
  float far = length( sight );
  vec3 dir = sight / far;
  // From the top of the mist down to what shows here, or to the floor's level where that's the valley.
  float foot = max( eye.y + sight.y, 0.0 );
  vec3 low = eye + dir * ( eye.y - foot ) / - dir.y;
  float deep = smoothstep( 5.6, 9.5, - 0.7071 * ( low.x + low.z ) );
  float tall = mix( 0.6, 3.0, deep );
  float stretch = max( tall - foot, 0.0 ) / - dir.y / STEPS;
  float through = 0.0;
  for ( float i = 0.5; i < STEPS; i ++ ) {
    float y = mix( foot, tall, i / STEPS );
    vec3 q = eye + dir * ( eye.y - y ) / - dir.y;
    through += clamp( ( heap( q.xz ) * tall - y ) / ( 0.6 * tall ), 0.0, 1.0 ) * stretch;
  }
  float hidden = 1.0 - exp( - through * mix( 1.15, 0.42, deep ) );

  vec3 mist = veil;
  vec3 halos = vec3( 0.0 );
  for ( int i = 0; i < LAMPS; i ++ ) {
    vec2 d = ( low.xz - lamps[ i ].xz ) * lamps[ i ].w;
    mist += tints[ i ] * exp( - dot( d, d ) );
    // By how close the line of sight passes the lamp, unless it meets something before it gets there.
    vec3 to = lamps[ i ].xyz - eye;
    float ring = max( 0.0, 1.0 - length( cross( to, dir ) ) * lamps[ i ].w );
    halos += tints[ i ] * ring * ring * ring * smoothstep( -0.5, 0.2, far - dot( to, dir ) );
  }
  outputColor = vec4( mix( inputColor.rgb, mist, hidden ) + halos * 0.8, inputColor.a );
}`;
