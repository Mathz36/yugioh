import * as THREE from 'three';

// Standard TCG card dimensions in 3D world units
export const CARD_WIDTH = 1.52;
export const CARD_HEIGHT = 2.18;
export const CARD_THICKNESS = 0.032;

// Generous Master Duel spacing between the 5 zone columns (-4.84, -2.42, 0, +2.42, +4.84)
export const ZONE_SPACING_X = 2.42;

// Expanded Z coordinates for the 4 field rows
export const Z_PLAYER_ST = 3.85;
export const Z_PLAYER_MONSTER = 1.35;
export const Z_OPPONENT_MONSTER = -1.45;
export const Z_OPPONENT_ST = -3.95;

// Direct attack impact Z edges
export const Z_OPPONENT_DIRECT_TARGET = -5.15;
export const Z_PLAYER_DIRECT_TARGET = 5.25;

// Animation durations (ms)
export const LUNGE_DURATION_MS = 540;
export const FLIP_DURATION_MS = 480;
export const SLAM_DURATION_MS = 420;
export const HIT_DURATION_MS = 420;

// Elevated camera positioning so the table sits centered with clear room for both straight 3D hands
export const CAM_POS = new THREE.Vector3(0, 16.2, 9.8);
export const CAM_LOOK_AT = new THREE.Vector3(0, -0.7, 1.25);
