#!/usr/bin/env python3
"""
Karachi -> Faisalabad (1,135 km) — Makoto Shinkai Twilight Cinema Flight
Self-contained headless Blender 4.x Python (bpy) render pipeline for Google Colab Pro
(NVIDIA L4 / A100 using CYCLES OPTIX/CUDA + OpenImageDenoise, or --preview for BLENDER_EEVEE_NEXT).

Usage:
  blender -b -P blender/render_flight.py -- --output-dir ./frames
  blender -b -P blender/render_flight.py -- --preview --output-dir ./frames_preview
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


# ---------------------------------------------------------------------------
# Color Palette (Makoto Shinkai Midnight Twilight x Luxury Stationery)
# ---------------------------------------------------------------------------
def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def srgb_to_linear(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


COL_SKY_DEEP = hex_to_linear_rgba("#070913")
COL_SKY_ZENITH = hex_to_linear_rgba("#111528")
COL_HORIZON_LOW = hex_to_linear_rgba("#2A1E30")
COL_HORIZON_HIGH = hex_to_linear_rgba("#4A2C3B")
COL_DUSTY_ROSE = hex_to_linear_rgba("#E68A99")
COL_SOFT_BLUSH = hex_to_linear_rgba("#F9D5DC")
COL_CHAMPAGNE = hex_to_linear_rgba("#F2CFA0")
COL_WARM_IVORY = hex_to_linear_rgba("#FAF2E6")
COL_CRIMSON_WAX = hex_to_linear_rgba("#9E2A3B")
COL_CITY_GOLD = hex_to_linear_rgba("#FFCC80")
COL_RAYLEIGH_BLUE = hex_to_linear_rgba("#6B8CFF")

TOTAL_FRAMES = 570
FPS = 60
RES_X = 1920
RES_Y = 1080


# ---------------------------------------------------------------------------
# CLI Parsing
# ---------------------------------------------------------------------------
def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    parser = argparse.ArgumentParser(description="Render Karachi -> Faisalabad Origami Flight")
    parser.add_argument("--output-dir", type=str, default="./frames", help="Directory for rendered PNG frames")
    parser.add_argument(
        "--preview",
        "--eevee",
        dest="preview",
        action="store_true",
        help="Use BLENDER_EEVEE_NEXT for fast ~30s test previews",
    )
    parser.add_argument("--start-frame", type=int, default=1)
    parser.add_argument("--end-frame", type=int, default=TOTAL_FRAMES)
    parser.add_argument("--samples", type=int, default=0, help="Override render samples (0 = auto)")
    parser.add_argument("--save-blend", type=str, default="", help="Optional path to save generated .blend file")
    return parser.parse_args(argv)


# ---------------------------------------------------------------------------
# Blender 4.x Safe Helpers
# ---------------------------------------------------------------------------
def set_socket(node, candidates: list[str], value) -> None:
    """Safely assign Principled BSDF or node sockets across Blender 4.0-4.4."""
    for name in candidates:
        if name in node.inputs:
            node.inputs[name].default_value = value
            return


def get_socket(node, candidates: list[str]):
    for name in candidates:
        if name in node.inputs:
            return node.inputs[name]
    raise KeyError(f"None of sockets {candidates} found on node {node.name}")


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_bezier_keyframe(fcurve, frame: int, value: float, interp: str = "BEZIER") -> None:
    kp = fcurve.keyframe_points.insert(frame, value)
    kp.interpolation = interp


def keyframe_value(node, frame: int, value: float) -> None:
    sock = node.outputs[0] if node.type == "VALUE" else node.inputs[0]
    sock.default_value = value
    sock.keyframe_insert("default_value", frame=frame)


def configure_render(scene: bpy.types.Scene, args: argparse.Namespace) -> None:
    scene.frame_start = max(1, args.start_frame)
    scene.frame_end = min(TOTAL_FRAMES, args.end_frame)
    scene.render.fps = FPS
    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 50 if args.preview else 100

    os.makedirs(args.output_dir, exist_ok=True)
    scene.render.filepath = str(Path(args.output_dir).resolve() / "frame_")
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 15

    # Motion blur (subtle 0.4 cinema shutter)
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.4

    # Color Management: AgX -> Filmic fallback
    vs = scene.view_settings
    vt_items = [item.identifier for item in vs.bl_rna.properties["view_transform"].enum_items]
    if "AgX" in vt_items:
        vs.view_transform = "AgX"
    elif "Filmic" in vt_items:
        vs.view_transform = "Filmic"

    for candidate_look in ("AgX - Medium High Contrast", "Medium High Contrast", "AgX - Base Contrast", "None"):
        try:
            vs.look = candidate_look
            break
        except TypeError:
            continue
    vs.exposure = 0.15
    vs.gamma = 1.0

    # Render Engine Setup
    engine_items = [item.identifier for item in scene.render.bl_rna.properties["engine"].enum_items]
    env_preview = os.environ.get("PREVIEW_EEVEE", "").strip().lower() in ("1", "true", "yes")
    use_preview = args.preview or env_preview

    if use_preview:
        eevee_id = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engine_items else "BLENDER_EEVEE"
        scene.render.engine = eevee_id
        if hasattr(scene, "eevee"):
            scene.eevee.taa_render_samples = args.samples if args.samples > 0 else 24
            if hasattr(scene.eevee, "use_volumetric_shadows"):
                scene.eevee.use_volumetric_shadows = True
        print(f"[render_flight] Configured fast preview mode: {eevee_id} ({scene.render.resolution_percentage}%)")
    else:
        scene.render.engine = "CYCLES"
        cycles = scene.cycles
        cycles.samples = args.samples if args.samples > 0 else 128
        cycles.use_adaptive_sampling = True
        cycles.adaptive_threshold = 0.015
        cycles.max_bounces = 8
        cycles.diffuse_bounces = 3
        cycles.glossy_bounces = 4
        cycles.transmission_bounces = 6
        cycles.volume_bounces = 2
        cycles.transparent_max_bounces = 8
        cycles.sample_clamp_direct = 10.0
        cycles.sample_clamp_indirect = 4.0

        # OpenImageDenoise
        cycles.use_denoising = True
        denoiser_items = [item.identifier for item in cycles.bl_rna.properties["denoiser"].enum_items]
        if "OPENIMAGEDENOISE" in denoiser_items:
            cycles.denoiser = "OPENIMAGEDENOISE"
        elif "OPTIX" in denoiser_items:
            cycles.denoiser = "OPTIX"
        if hasattr(cycles, "denoising_input_passes"):
            try:
                cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
            except TypeError:
                pass

        # Enable NVIDIA GPU (OPTIX -> CUDA fallback)
        gpu_enabled = False
        try:
            cprefs = bpy.context.preferences.addons["cycles"].preferences
            for backend in ("OPTIX", "CUDA"):
                try:
                    cprefs.compute_device_type = backend
                    if hasattr(cprefs, "refresh_devices"):
                        cprefs.refresh_devices()
                    else:
                        cprefs.get_devices()
                    gpus = [d for d in cprefs.devices if d.type != "CPU"]
                    if gpus:
                        for d in cprefs.devices:
                            d.use = d.type != "CPU"
                        cycles.device = "GPU"
                        gpu_enabled = True
                        print(f"[render_flight] Enabled Cycles GPU via {backend}: {[d.name for d in gpus]}")
                        break
                except Exception:
                    continue
        except Exception as exc:
            print(f"[render_flight] GPU setup warning: {exc}")

        if not gpu_enabled:
            cycles.device = "CPU"
            print("[render_flight] No CUDA/OPTIX GPU detected; falling back to Cycles CPU")


# ---------------------------------------------------------------------------
# 1. World Twilight Sky & Deep-Space Twinkling Starfield
# ---------------------------------------------------------------------------
def build_world(scene: bpy.types.Scene) -> None:
    world = bpy.data.worlds.new("ShinkaiTwilightWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.0

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex_coord.outputs["Generated"], sep_xyz.inputs["Vector"])

    # Elevation gradient: #4A2C3B -> #2A1E30 -> #111528 -> #070913
    map_elev = nt.nodes.new("ShaderNodeMapRange")
    map_elev.inputs["From Min"].default_value = -0.04
    map_elev.inputs["From Max"].default_value = 0.45
    map_elev.clamp = True
    nt.links.new(sep_xyz.outputs["Z"], map_elev.inputs["Value"])

    sky_ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = sky_ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = COL_HORIZON_HIGH
    cr.elements[1].position = 1.0
    cr.elements[1].color = COL_SKY_DEEP
    e1 = cr.elements.new(0.24)
    e1.color = COL_HORIZON_LOW
    e2 = cr.elements.new(0.58)
    e2.color = COL_SKY_ZENITH
    nt.links.new(map_elev.outputs["Result"], sky_ramp.inputs["Fac"])

    # Horizon dust fade to pure #070913 midnight ink during climax handoff (frames 515-568)
    twilight_mix = nt.nodes.new("ShaderNodeMix")
    twilight_mix.data_type = "RGBA"
    twilight_mix.inputs[6].default_value = COL_SKY_DEEP
    nt.links.new(sky_ramp.outputs["Color"], twilight_mix.inputs[7])

    twilight_factor = nt.nodes.new("ShaderNodeValue")
    twilight_factor.name = "TwilightHorizonFade"
    keyframe_value(twilight_factor, 1, 1.0)
    keyframe_value(twilight_factor, 512, 1.0)
    keyframe_value(twilight_factor, 566, 0.0)
    nt.links.new(twilight_factor.outputs["Value"], twilight_mix.inputs[0])

    # Crisp dual-scale Voronoi deep-space starfield with subtle 4D twinkle
    vor_bright = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_bright.inputs["Scale"].default_value = 185.0
    nt.links.new(tex_coord.outputs["Generated"], vor_bright.inputs["Vector"])

    star_ramp = nt.nodes.new("ShaderNodeValToRGB")
    star_ramp.color_ramp.elements[0].position = 0.0
    star_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    star_ramp.color_ramp.elements[1].position = 0.055
    star_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(vor_bright.outputs["Distance"], star_ramp.inputs["Fac"])

    # Twinkle modulation
    twinkle_noise = nt.nodes.new("ShaderNodeTexNoise")
    twinkle_noise.noise_dimensions = "4D"
    twinkle_noise.inputs["Scale"].default_value = 45.0
    twinkle_noise.inputs["Detail"].default_value = 2.0
    nt.links.new(tex_coord.outputs["Generated"], twinkle_noise.inputs["Vector"])

    w_val = nt.nodes.new("ShaderNodeValue")
    keyframe_value(w_val, 1, 0.0)
    keyframe_value(w_val, TOTAL_FRAMES, 2.8)
    nt.links.new(w_val.outputs["Value"], twinkle_noise.inputs["W"])

    twinkle_map = nt.nodes.new("ShaderNodeMapRange")
    twinkle_map.inputs["From Min"].default_value = 0.35
    twinkle_map.inputs["From Max"].default_value = 0.72
    twinkle_map.inputs["To Min"].default_value = 0.45
    twinkle_map.inputs["To Max"].default_value = 1.65
    twinkle_map.clamp = True
    nt.links.new(twinkle_noise.outputs["Fac"], twinkle_map.inputs["Value"])

    # Warm ivory/champagne star tint
    star_tint = nt.nodes.new("ShaderNodeValToRGB")
    star_tint.color_ramp.elements[0].position = 0.25
    star_tint.color_ramp.elements[0].color = COL_WARM_IVORY
    star_tint.color_ramp.elements[1].position = 0.78
    star_tint.color_ramp.elements[1].color = COL_CHAMPAGNE
    nt.links.new(vor_bright.outputs["Color"], star_tint.inputs["Fac"])

    star_intensity = nt.nodes.new("ShaderNodeMath")
    star_intensity.operation = "MULTIPLY"
    nt.links.new(star_ramp.outputs["Color"], star_intensity.inputs[0])
    nt.links.new(twinkle_map.outputs["Result"], star_intensity.inputs[1])

    star_rgb = nt.nodes.new("ShaderNodeVectorMath")
    star_rgb.operation = "SCALE"
    nt.links.new(star_tint.outputs["Color"], star_rgb.inputs[0])
    nt.links.new(star_intensity.outputs["Value"], star_rgb.inputs["Scale"])

    # Add stars onto twilight gradient
    add_sky = nt.nodes.new("ShaderNodeVectorMath")
    add_sky.operation = "ADD"
    nt.links.new(twilight_mix.outputs[2], add_sky.inputs[0])
    nt.links.new(star_rgb.outputs["Vector"], add_sky.inputs[1])

    nt.links.new(add_sky.outputs["Vector"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


# ---------------------------------------------------------------------------
# 2. Curved Night Earth Horizon + Atmospheric Rim + Volumetric Clouds
# ---------------------------------------------------------------------------
EARTH_RADIUS = 180.0
EARTH_CENTER = Vector((0.0, 26.0, -181.2))
KARACHI_POS = Vector((-20.5, -2.5, 0.55))
FAISALABAD_POS = Vector((19.5, 23.0, 0.65))


def project_onto_earth(xy_pos: Vector, altitude: float = 0.0) -> Vector:
    """Return world coordinates perched cleanly on the curved planetary surface."""
    radial = Vector((xy_pos.x - EARTH_CENTER.x, xy_pos.y - EARTH_CENTER.y, EARTH_RADIUS))
    radial.normalize()
    return EARTH_CENTER + radial * (EARTH_RADIUS + altitude)


def build_earth_and_atmosphere(scene: bpy.types.Scene) -> tuple[bpy.types.Object, bpy.types.Object]:
    # --- Earth Surface Sphere ---
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=192,
        ring_count=128,
        radius=EARTH_RADIUS,
        location=EARTH_CENTER,
    )
    earth = bpy.context.active_object
    earth.name = "NightEarthHorizon"
    bpy.ops.object.shade_smooth()

    mat_earth = bpy.data.materials.new("NightEarthMat")
    mat_earth.use_nodes = True
    nt = mat_earth.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix_fade = nt.nodes.new("ShaderNodeMixShader")

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex_coord.outputs["Object"], sep.inputs["Vector"])

    # Arabian Sea coastline near Karachi (x < -14, y < -18 in earth-local space)
    coast_noise = nt.nodes.new("ShaderNodeTexNoise")
    coast_noise.inputs["Scale"].default_value = 0.08
    coast_noise.inputs["Detail"].default_value = 5.0
    nt.links.new(tex_coord.outputs["Object"], coast_noise.inputs["Vector"])

    coast_shift = nt.nodes.new("ShaderNodeMath")
    coast_shift.operation = "MULTIPLY_ADD"
    coast_shift.inputs[1].default_value = 9.0
    coast_shift.inputs[2].default_value = -16.5
    nt.links.new(coast_noise.outputs["Fac"], coast_shift.inputs[0])

    # Ocean vs Land mask (0 = Arabian Sea, 1 = Landmass)
    ocean_sub = nt.nodes.new("ShaderNodeMath")
    ocean_sub.operation = "SUBTRACT"
    nt.links.new(sep.outputs["X"], ocean_sub.inputs[0])
    nt.links.new(coast_shift.outputs["Value"], ocean_sub.inputs[1])

    land_mask = nt.nodes.new("ShaderNodeMapRange")
    land_mask.inputs["From Min"].default_value = -5.5
    land_mask.inputs["From Max"].default_value = 2.5
    land_mask.clamp = True
    nt.links.new(ocean_sub.outputs["Value"], land_mask.inputs["Value"])

    # Surface albedo & ocean/land roughness contrast
    base_mix = nt.nodes.new("ShaderNodeMix")
    base_mix.data_type = "RGBA"
    base_mix.inputs[6].default_value = hex_to_linear_rgba("#040814")  # dark Arabian Sea
    base_mix.inputs[7].default_value = hex_to_linear_rgba("#0B0D18")  # night terrain
    nt.links.new(land_mask.outputs["Result"], base_mix.inputs[0])
    nt.links.new(base_mix.outputs[2], bsdf.inputs["Base Color"])

    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.inputs["From Min"].default_value = 0.0
    rough_map.inputs["From Max"].default_value = 1.0
    rough_map.inputs["To Min"].default_value = 0.09  # glossy ocean
    rough_map.inputs["To Max"].default_value = 0.82  # matte night landmass
    nt.links.new(land_mask.outputs["Result"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    # City light clusters: Karachi Coastal Hub + Faisalabad 8-Bazaar Radial Grid
    khi_local = project_onto_earth(KARACHI_POS) - EARTH_CENTER
    lyp_local = project_onto_earth(FAISALABAD_POS) - EARTH_CENTER

    def make_city_falloff(center_vec: Vector, radius: float):
        dist = nt.nodes.new("ShaderNodeVectorMath")
        dist.operation = "DISTANCE"
        dist.inputs[1].default_value = tuple(center_vec)
        nt.links.new(tex_coord.outputs["Object"], dist.inputs[0])

        fall = nt.nodes.new("ShaderNodeMapRange")
        fall.inputs["From Min"].default_value = 0.0
        fall.inputs["From Max"].default_value = radius
        fall.inputs["To Min"].default_value = 1.0
        fall.inputs["To Max"].default_value = 0.0
        fall.clamp = True
        fall.interpolation_type = "SMOOTHSTEP"
        nt.links.new(dist.outputs["Value"], fall.inputs["Value"])
        return dist, fall

    _, khi_fall = make_city_falloff(khi_local, 13.5)
    lyp_dist, lyp_fall = make_city_falloff(lyp_local, 12.0)

    # Radial 8-spoke pattern around Faisalabad Ghanta Ghar
    lyp_delta = nt.nodes.new("ShaderNodeVectorMath")
    lyp_delta.operation = "SUBTRACT"
    lyp_delta.inputs[1].default_value = tuple(lyp_local)
    nt.links.new(tex_coord.outputs["Object"], lyp_delta.inputs[0])

    lyp_sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(lyp_delta.outputs["Vector"], lyp_sep.inputs["Vector"])

    atan2_node = nt.nodes.new("ShaderNodeMath")
    atan2_node.operation = "ARCTAN2"
    nt.links.new(lyp_sep.outputs["Y"], atan2_node.inputs[0])
    nt.links.new(lyp_sep.outputs["X"], atan2_node.inputs[1])

    mul4 = nt.nodes.new("ShaderNodeMath")
    mul4.operation = "MULTIPLY"
    mul4.inputs[1].default_value = 4.0
    nt.links.new(atan2_node.outputs["Value"], mul4.inputs[0])

    sin_spoke = nt.nodes.new("ShaderNodeMath")
    sin_spoke.operation = "SINE"
    nt.links.new(mul4.outputs["Value"], sin_spoke.inputs[0])

    abs_spoke = nt.nodes.new("ShaderNodeMath")
    abs_spoke.operation = "ABSOLUTE"
    nt.links.new(sin_spoke.outputs["Value"], abs_spoke.inputs[0])

    spoke_mask = nt.nodes.new("ShaderNodeMapRange")
    spoke_mask.inputs["From Min"].default_value = 0.0
    spoke_mask.inputs["From Max"].default_value = 0.22
    spoke_mask.inputs["To Min"].default_value = 1.0
    spoke_mask.inputs["To Max"].default_value = 0.18
    spoke_mask.clamp = True
    nt.links.new(abs_spoke.outputs["Value"], spoke_mask.inputs["Value"])

    # Concentric bazaar ring boulevards around Ghanta Ghar
    ring_wave = nt.nodes.new("ShaderNodeMath")
    ring_wave.operation = "MULTIPLY"
    ring_wave.inputs[1].default_value = 2.1
    nt.links.new(lyp_dist.outputs["Value"], ring_wave.inputs[0])

    ring_sin = nt.nodes.new("ShaderNodeMath")
    ring_sin.operation = "SINE"
    nt.links.new(ring_wave.outputs["Value"], ring_sin.inputs[0])

    ring_mask = nt.nodes.new("ShaderNodeMapRange")
    ring_mask.inputs["From Min"].default_value = 0.72
    ring_mask.inputs["From Max"].default_value = 0.98
    ring_mask.clamp = True
    nt.links.new(ring_sin.outputs["Value"], ring_mask.inputs["Value"])

    lyp_grid_max = nt.nodes.new("ShaderNodeMath")
    lyp_grid_max.operation = "MAXIMUM"
    nt.links.new(spoke_mask.outputs["Result"], lyp_grid_max.inputs[0])
    nt.links.new(ring_mask.outputs["Result"], lyp_grid_max.inputs[1])

    lyp_radial = nt.nodes.new("ShaderNodeMath")
    lyp_radial.operation = "MULTIPLY"
    nt.links.new(lyp_fall.outputs["Result"], lyp_radial.inputs[0])
    nt.links.new(lyp_grid_max.outputs["Value"], lyp_radial.inputs[1])

    # Pinpoint city streetlamps via Voronoi + cluster noise
    city_vor = nt.nodes.new("ShaderNodeTexVoronoi")
    city_vor.inputs["Scale"].default_value = 5.2
    nt.links.new(tex_coord.outputs["Object"], city_vor.inputs["Vector"])

    pinpoint = nt.nodes.new("ShaderNodeValToRGB")
    pinpoint.color_ramp.elements[0].position = 0.0
    pinpoint.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    pinpoint.color_ramp.elements[1].position = 0.24
    pinpoint.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(city_vor.outputs["Distance"], pinpoint.inputs["Fac"])

    # Combine Karachi + Faisalabad + sparse inland towns
    town_noise = nt.nodes.new("ShaderNodeTexNoise")
    town_noise.inputs["Scale"].default_value = 0.22
    town_noise.inputs["Detail"].default_value = 4.0
    nt.links.new(tex_coord.outputs["Object"], town_noise.inputs["Vector"])

    town_mask = nt.nodes.new("ShaderNodeMapRange")
    town_mask.inputs["From Min"].default_value = 0.64
    town_mask.inputs["From Max"].default_value = 0.82
    town_mask.inputs["To Max"].default_value = 0.35
    town_mask.clamp = True
    nt.links.new(town_noise.outputs["Fac"], town_mask.inputs["Value"])

    khi_land = nt.nodes.new("ShaderNodeMath")
    khi_land.operation = "MULTIPLY"
    nt.links.new(khi_fall.outputs["Result"], khi_land.inputs[0])
    nt.links.new(land_mask.outputs["Result"], khi_land.inputs[1])

    cities_add1 = nt.nodes.new("ShaderNodeMath")
    cities_add1.operation = "ADD"
    nt.links.new(khi_land.outputs["Value"], cities_add1.inputs[0])
    nt.links.new(lyp_radial.outputs["Value"], cities_add1.inputs[1])

    cities_add2 = nt.nodes.new("ShaderNodeMath")
    cities_add2.operation = "ADD"
    nt.links.new(cities_add1.outputs["Value"], cities_add2.inputs[0])
    nt.links.new(town_mask.outputs["Result"], cities_add2.inputs[1])

    city_lights = nt.nodes.new("ShaderNodeMath")
    city_lights.operation = "MULTIPLY"
    nt.links.new(cities_add2.outputs["Value"], city_lights.inputs[0])
    nt.links.new(pinpoint.outputs["Color"], city_lights.inputs[1])

    city_boost = nt.nodes.new("ShaderNodeMath")
    city_boost.operation = "MULTIPLY"
    city_boost.inputs[1].default_value = 9.5
    nt.links.new(city_lights.outputs["Value"], city_boost.inputs[0])

    set_socket(bsdf, ["Emission Color", "Emission"], COL_CITY_GOLD)
    nt.links.new(city_boost.outputs["Value"], get_socket(bsdf, ["Emission Strength"]))

    # Fade Earth out cleanly into #070913 during climax handoff (frames 516-566)
    earth_vis = nt.nodes.new("ShaderNodeValue")
    earth_vis.name = "EarthVisibility"
    keyframe_value(earth_vis, 1, 1.0)
    keyframe_value(earth_vis, 515, 1.0)
    keyframe_value(earth_vis, 565, 0.0)

    nt.links.new(earth_vis.outputs["Value"], mix_fade.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix_fade.inputs[1])
    nt.links.new(bsdf.outputs["BSDF"], mix_fade.inputs[2])
    nt.links.new(mix_fade.outputs["Shader"], out.inputs["Surface"])

    earth.data.materials.append(mat_earth)

    # Gentle recession of Earth during frames 516-570
    earth.location = EARTH_CENTER
    earth.keyframe_insert("location", frame=1)
    earth.keyframe_insert("location", frame=515)
    earth.location = EARTH_CENTER + Vector((0.0, 0.0, -7.5))
    earth.keyframe_insert("location", frame=570)

    # --- Luminous Rayleigh Atmospheric Fresnel Rim Shell ---
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=160,
        ring_count=96,
        radius=EARTH_RADIUS + 1.85,
        location=EARTH_CENTER,
    )
    atmo = bpy.context.active_object
    atmo.name = "RayleighAtmosphereRim"
    bpy.ops.object.shade_smooth()
    atmo.parent = earth
    atmo.matrix_parent_inverse = earth.matrix_world.inverted()

    mat_atmo = bpy.data.materials.new("RayleighAtmosphereMat")
    mat_atmo.use_nodes = True
    ant = mat_atmo.node_tree
    ant.nodes.clear()

    a_out = ant.nodes.new("ShaderNodeOutputMaterial")
    a_add = ant.nodes.new("ShaderNodeAddShader")
    a_trans = ant.nodes.new("ShaderNodeBsdfTransparent")
    a_emit = ant.nodes.new("ShaderNodeEmission")

    lw = ant.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.22

    rim_ramp = ant.nodes.new("ShaderNodeValToRGB")
    rc = rim_ramp.color_ramp
    rc.elements[0].position = 0.52
    rc.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    rc.elements[1].position = 0.96
    rc.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    ant.links.new(lw.outputs["Facing"], rim_ramp.inputs["Fac"])

    # Blend Rayleigh blue (#6B8CFF) into Dusty Rose (#E68A99) horizon twilight haze
    atmo_col = ant.nodes.new("ShaderNodeValToRGB")
    ac = atmo_col.color_ramp
    ac.elements[0].position = 0.55
    ac.elements[0].color = COL_DUSTY_ROSE
    ac.elements[1].position = 0.92
    ac.elements[1].color = COL_RAYLEIGH_BLUE
    ant.links.new(lw.outputs["Facing"], atmo_col.inputs["Fac"])

    atmo_fade = ant.nodes.new("ShaderNodeValue")
    keyframe_value(atmo_fade, 1, 2.2)
    keyframe_value(atmo_fade, 514, 2.2)
    keyframe_value(atmo_fade, 564, 0.0)

    atmo_str = ant.nodes.new("ShaderNodeMath")
    atmo_str.operation = "MULTIPLY"
    ant.links.new(rim_ramp.outputs["Color"], atmo_str.inputs[0])
    ant.links.new(atmo_fade.outputs["Value"], atmo_str.inputs[1])

    ant.links.new(atmo_col.outputs["Color"], a_emit.inputs["Color"])
    ant.links.new(atmo_str.outputs["Value"], a_emit.inputs["Strength"])
    ant.links.new(a_trans.outputs["BSDF"], a_add.inputs[0])
    ant.links.new(a_emit.outputs["Emission"], a_add.inputs[1])
    ant.links.new(a_add.outputs["Shader"], a_out.inputs["Surface"])

    atmo.data.materials.append(mat_atmo)
    return earth, atmo


def build_volumetric_clouds(scene: bpy.types.Scene) -> bpy.types.Object:
    """Subtle volumetric twilight cloud wisps drifting above the curved Earth horizon."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 12.0, 3.8))
    clouds = bpy.context.active_object
    clouds.name = "VolumetricTwilightClouds"
    clouds.scale = (58.0, 46.0, 3.2)

    mat_cloud = bpy.data.materials.new("VolumetricCloudMat")
    mat_cloud.use_nodes = True
    nt = mat_cloud.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = COL_SOFT_BLUSH
    vol.inputs["Anisotropy"].default_value = 0.65
    if "Emission Color" in vol.inputs:
        vol.inputs["Emission Color"].default_value = COL_HORIZON_HIGH
    if "Emission Strength" in vol.inputs:
        vol.inputs["Emission Strength"].default_value = 0.015

    tex = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (0.14, 0.16, 0.85)
    nt.links.new(tex.outputs["Object"], mapping.inputs["Vector"])

    # Gentle horizontal cloud drift across 570 frames
    mapping.inputs["Location"].default_value = (0.0, 0.0, 0.0)
    mapping.inputs["Location"].keyframe_insert("default_value", frame=1)
    mapping.inputs["Location"].default_value = (0.55, 0.22, 0.0)
    mapping.inputs["Location"].keyframe_insert("default_value", frame=TOTAL_FRAMES)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.6
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.58
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])

    wisp_ramp = nt.nodes.new("ShaderNodeMapRange")
    wisp_ramp.inputs["From Min"].default_value = 0.54
    wisp_ramp.inputs["From Max"].default_value = 0.78
    wisp_ramp.inputs["To Min"].default_value = 0.0
    wisp_ramp.inputs["To Max"].default_value = 0.055
    wisp_ramp.clamp = True
    nt.links.new(noise.outputs["Fac"], wisp_ramp.inputs["Value"])

    # Soft vertical & edge envelope so clouds never clip box bounds
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex.outputs["Generated"], sep.inputs["Vector"])

    z_dist = nt.nodes.new("ShaderNodeMath")
    z_dist.operation = "SUBTRACT"
    z_dist.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs["Z"], z_dist.inputs[0])

    z_abs = nt.nodes.new("ShaderNodeMath")
    z_abs.operation = "ABSOLUTE"
    nt.links.new(z_dist.outputs["Value"], z_abs.inputs[0])

    z_env = nt.nodes.new("ShaderNodeMapRange")
    z_env.inputs["From Min"].default_value = 0.05
    z_env.inputs["From Max"].default_value = 0.48
    z_env.inputs["To Min"].default_value = 1.0
    z_env.inputs["To Max"].default_value = 0.0
    z_env.clamp = True
    nt.links.new(z_abs.outputs["Value"], z_env.inputs["Value"])

    # Fade clouds out before WebGL handoff
    cloud_fade = nt.nodes.new("ShaderNodeValue")
    keyframe_value(cloud_fade, 1, 1.0)
    keyframe_value(cloud_fade, 500, 1.0)
    keyframe_value(cloud_fade, 558, 0.0)

    dens1 = nt.nodes.new("ShaderNodeMath")
    dens1.operation = "MULTIPLY"
    nt.links.new(wisp_ramp.outputs["Result"], dens1.inputs[0])
    nt.links.new(z_env.outputs["Result"], dens1.inputs[1])

    dens2 = nt.nodes.new("ShaderNodeMath")
    dens2.operation = "MULTIPLY"
    nt.links.new(dens1.outputs["Value"], dens2.inputs[0])
    nt.links.new(cloud_fade.outputs["Value"], dens2.inputs[1])

    nt.links.new(dens2.outputs["Value"], vol.inputs["Density"])
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    clouds.data.materials.append(mat_cloud)
    return clouds


# ---------------------------------------------------------------------------
# 3. Hero Subject: Multi-Fold 3D Origami Letter-Plane + Crimson Wax Seal
# ---------------------------------------------------------------------------
def build_dissolve_material(
    name: str,
    base_color,
    roughness: float,
    metallic: float = 0.0,
    subsurface: float = 0.0,
    coat: float = 0.0,
    fiber_bump: bool = False,
) -> bpy.types.Material:
    """Luxury stationery material with noise-driven golden-rose stardust dissolve at frames 520-562."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    emit_edge = nt.nodes.new("ShaderNodeEmission")
    emit_edge.inputs["Color"].default_value = COL_CHAMPAGNE
    emit_edge.inputs["Strength"].default_value = 14.0

    set_socket(bsdf, ["Base Color"], base_color)
    set_socket(bsdf, ["Roughness"], roughness)
    set_socket(bsdf, ["Metallic"], metallic)
    if subsurface > 0.0:
        set_socket(bsdf, ["Subsurface Weight", "Subsurface"], subsurface)
        set_socket(bsdf, ["Subsurface Scale"], 0.012)
    if coat > 0.0:
        set_socket(bsdf, ["Coat Weight", "Coat"], coat)
        set_socket(bsdf, ["Coat Roughness"], 0.12)
    set_socket(bsdf, ["Sheen Weight", "Sheen"], 0.22 if fiber_bump else 0.0)

    tex = nt.nodes.new("ShaderNodeTexCoord")

    if fiber_bump:
        fiber1 = nt.nodes.new("ShaderNodeTexNoise")
        fiber1.inputs["Scale"].default_value = 95.0
        fiber1.inputs["Detail"].default_value = 8.0
        fiber1.inputs["Roughness"].default_value = 0.65
        nt.links.new(tex.outputs["Object"], fiber1.inputs["Vector"])

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.085
        bump.inputs["Distance"].default_value = 0.002
        nt.links.new(fiber1.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # Climax Stardust Dissolve Mask (frames 520 -> 562)
    d_noise = nt.nodes.new("ShaderNodeTexNoise")
    d_noise.inputs["Scale"].default_value = 8.5
    d_noise.inputs["Detail"].default_value = 5.0
    nt.links.new(tex.outputs["Object"], d_noise.inputs["Vector"])

    thresh = nt.nodes.new("ShaderNodeValue")
    thresh.name = f"{name}_Dissolve"
    keyframe_value(thresh, 1, -0.15)
    keyframe_value(thresh, 518, -0.15)
    keyframe_value(thresh, 560, 1.18)

    diff = nt.nodes.new("ShaderNodeMath")
    diff.operation = "SUBTRACT"
    nt.links.new(d_noise.outputs["Fac"], diff.inputs[0])
    nt.links.new(thresh.outputs["Value"], diff.inputs[1])

    # Solid vs Transparent mask
    solid_mask = nt.nodes.new("ShaderNodeMapRange")
    solid_mask.inputs["From Min"].default_value = 0.0
    solid_mask.inputs["From Max"].default_value = 0.04
    solid_mask.clamp = True
    nt.links.new(diff.outputs["Value"], solid_mask.inputs["Value"])

    # Glowing golden-rose edge band right along dissolve front
    abs_diff = nt.nodes.new("ShaderNodeMath")
    abs_diff.operation = "ABSOLUTE"
    nt.links.new(diff.outputs["Value"], abs_diff.inputs[0])

    edge_band = nt.nodes.new("ShaderNodeMapRange")
    edge_band.inputs["From Min"].default_value = 0.0
    edge_band.inputs["From Max"].default_value = 0.075
    edge_band.inputs["To Min"].default_value = 1.0
    edge_band.inputs["To Max"].default_value = 0.0
    edge_band.clamp = True
    nt.links.new(abs_diff.outputs["Value"], edge_band.inputs["Value"])

    mix_edge = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(edge_band.outputs["Result"], mix_edge.inputs["Fac"])
    nt.links.new(bsdf.outputs["BSDF"], mix_edge.inputs[1])
    nt.links.new(emit_edge.outputs["Emission"], mix_edge.inputs[2])

    mix_trans = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(solid_mask.outputs["Result"], mix_trans.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix_trans.inputs[1])
    nt.links.new(mix_edge.outputs["Shader"], mix_trans.inputs[2])

    nt.links.new(mix_trans.outputs["Shader"], out.inputs["Surface"])
    return mat


def build_origami_plane() -> tuple[bpy.types.Object, bpy.types.Object]:
    """Construct a genuine 14-vertex multi-fold 3D origami letter-plane with wax seal."""
    mesh = bpy.data.meshes.new("OrigamiLetterPlaneMesh")
    obj = bpy.data.objects.new("OrigamiLetterPlane", mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()

    # Nose points along +Y, wings span +/-X, vertical keel along -Z
    v_nose = bm.verts.new((0.0, 0.62, 0.008))
    v_keel_mid = bm.verts.new((0.0, 0.04, -0.095))
    v_keel_tail = bm.verts.new((0.0, -0.44, -0.055))

    # Inner fuselage crease ridges (left/right)
    v_in_f_l = bm.verts.new((-0.036, 0.34, 0.032))
    v_in_f_r = bm.verts.new((0.036, 0.34, 0.032))
    v_in_t_l = bm.verts.new((-0.068, -0.42, 0.038))
    v_in_t_r = bm.verts.new((0.068, -0.42, 0.038))

    # Main delta wing creases (slight dihedral)
    v_wing_m_l = bm.verts.new((-0.24, -0.06, 0.064))
    v_wing_m_r = bm.verts.new((0.24, -0.06, 0.064))
    v_wing_t_l = bm.verts.new((-0.34, -0.45, 0.072))
    v_wing_t_r = bm.verts.new((0.34, -0.45, 0.072))

    # Upturned outer wingtip winglets (signature luxury gold-trimmed fold)
    v_tip_f_l = bm.verts.new((-0.295, -0.10, 0.112))
    v_tip_f_r = bm.verts.new((0.295, -0.10, 0.112))
    v_tip_t_l = bm.verts.new((-0.405, -0.47, 0.128))
    v_tip_t_r = bm.verts.new((0.405, -0.47, 0.128))

    bm.verts.ensure_lookup_table()

    # Valley keel faces (slot 0: cotton paper)
    paper_faces = [
        (v_nose, v_in_f_l, v_keel_mid),
        (v_in_f_l, v_in_t_l, v_keel_tail, v_keel_mid),
        (v_nose, v_keel_mid, v_in_f_r),
        (v_in_f_r, v_keel_mid, v_keel_tail, v_in_t_r),
        # Main delta wings
        (v_nose, v_wing_m_l, v_in_f_l),
        (v_in_f_l, v_wing_m_l, v_wing_t_l, v_in_t_l),
        (v_nose, v_in_f_r, v_wing_m_r),
        (v_in_f_r, v_in_t_r, v_wing_t_r, v_wing_m_r),
    ]

    # Gold-trimmed outer wingtip folds (slot 1: champagne gold foil edge)
    trim_faces = [
        (v_wing_m_l, v_tip_f_l, v_tip_t_l, v_wing_t_l),
        (v_wing_m_r, v_wing_t_r, v_tip_t_r, v_tip_f_r),
    ]

    for verts in paper_faces:
        f = bm.faces.new(verts)
        f.material_index = 0
    for verts in trim_faces:
        f = bm.faces.new(verts)
        f.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    # Realistic cotton paper thickness + delicate folded crease bevel
    solidify = obj.modifiers.new(name="PaperThickness", type="SOLIDIFY")
    solidify.thickness = 0.0045
    solidify.offset = 0.0
    solidify.use_even_offset = True

    bevel = obj.modifiers.new(name="CreaseBevel", type="BEVEL")
    bevel.width = 0.0018
    bevel.segments = 3
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = math.radians(25.0)

    mat_paper = build_dissolve_material(
        "CottonPaperMat",
        base_color=COL_WARM_IVORY,
        roughness=0.72,
        metallic=0.0,
        subsurface=0.22,
        fiber_bump=True,
    )
    mat_gold = build_dissolve_material(
        "ChampagneGoldTrimMat",
        base_color=COL_CHAMPAGNE,
        roughness=0.22,
        metallic=0.92,
    )
    obj.data.materials.append(mat_paper)
    obj.data.materials.append(mat_gold)

    # --- Embossed Crimson Wax Seal (#9E2A3B) on upper fuselage ---
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32,
        radius=0.044,
        depth=0.011,
        location=(0.0, 0.08, 0.042),
    )
    seal = bpy.context.active_object
    seal.name = "CrimsonWaxSeal"
    bpy.ops.object.shade_smooth()

    # Sculpt organic pressed wax rim + recessed center stamp
    bm_seal = bmesh.new()
    bm_seal.from_mesh(seal.data)
    for v in bm_seal.verts:
        r = math.hypot(v.co.x, v.co.y)
        ang = math.atan2(v.co.y, v.co.x)
        wobble = 1.0 + 0.07 * math.sin(ang * 5.0) + 0.04 * math.cos(ang * 3.0)
        v.co.x *= wobble
        v.co.y *= wobble
        if v.co.z > 0.0 and r > 0.028:
            v.co.z += 0.0045  # raised pressed wax lip
    bm_seal.to_mesh(seal.data)
    bm_seal.free()

    mat_wax = build_dissolve_material(
        "CrimsonWaxMat",
        base_color=COL_CRIMSON_WAX,
        roughness=0.18,
        metallic=0.02,
        subsurface=0.14,
        coat=0.38,
    )
    seal.data.materials.append(mat_wax)
    seal.parent = obj

    return obj, seal


# ---------------------------------------------------------------------------
# 4. Architectural Champagne-Gold Light Sculptures (Mazar-e-Quaid & Ghanta Ghar)
# ---------------------------------------------------------------------------
def build_champagne_sculpture_material(name: str, fade_out_frame: int = 560) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    add_sh = nt.nodes.new("ShaderNodeAddShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emit = nt.nodes.new("ShaderNodeEmission")

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.12
    ramp.color_ramp.elements[0].color = COL_CHAMPAGNE
    ramp.color_ramp.elements[1].position = 0.88
    ramp.color_ramp.elements[1].color = COL_WARM_IVORY
    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])

    fade_val = nt.nodes.new("ShaderNodeValue")
    keyframe_value(fade_val, 1, 1.0)
    keyframe_value(fade_val, 514, 1.0)
    keyframe_value(fade_val, fade_out_frame, 0.0)

    strength_map = nt.nodes.new("ShaderNodeMapRange")
    strength_map.inputs["From Min"].default_value = 0.0
    strength_map.inputs["From Max"].default_value = 1.0
    strength_map.inputs["To Min"].default_value = 0.65
    strength_map.inputs["To Max"].default_value = 4.2
    nt.links.new(lw.outputs["Facing"], strength_map.inputs["Value"])

    mul_fade = nt.nodes.new("ShaderNodeMath")
    mul_fade.operation = "MULTIPLY"
    nt.links.new(strength_map.outputs["Result"], mul_fade.inputs[0])
    nt.links.new(fade_val.outputs["Value"], mul_fade.inputs[1])

    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(mul_fade.outputs["Value"], emit.inputs["Strength"])
    nt.links.new(trans.outputs["BSDF"], add_sh.inputs[0])
    nt.links.new(emit.outputs["Emission"], add_sh.inputs[1])
    nt.links.new(add_sh.outputs["Shader"], out.inputs["Surface"])
    return mat


def build_mazar_e_quaid() -> bpy.types.Object:
    """Translucent champagne-gold architectural light sculpture of Mazar-e-Quaid (Karachi)."""
    base_pos = project_onto_earth(KARACHI_POS, altitude=0.05)
    root = bpy.data.objects.new("MazarEQuaid_Sculpture", None)
    bpy.context.collection.objects.link(root)
    root.location = base_pos

    mat = build_champagne_sculpture_material("MazarEQuaidGoldLight")

    # Tiered marble-like podium
    for idx, (sx, sy, sz, z_off) in enumerate([(2.6, 2.6, 0.22, 0.11), (2.05, 2.05, 0.24, 0.34)]):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, z_off))
        p = bpy.context.active_object
        p.name = f"MazarPodium_{idx}"
        p.scale = (sx, sy, sz)
        p.data.materials.append(mat)
        p.parent = root

    # Main tapered modernist cubic mausoleum body
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.02))
    body = bpy.context.active_object
    body.name = "MazarMainChamber"
    body.scale = (1.38, 1.38, 1.12)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    for v in bm.verts:
        if v.co.z > 0.0:
            v.co.x *= 0.88
            v.co.y *= 0.88
    bm.to_mesh(body.data)
    bm.free()
    body.data.materials.append(mat)
    body.parent = root

    # Four Moorish pointed arch portal frames
    for ang_deg in (0, 90, 180, 270):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.34,
            minor_radius=0.032,
            location=(0.0, 0.0, 0.84),
        )
        arch = bpy.context.active_object
        arch.name = f"MazarArch_{ang_deg}"
        rad = math.radians(ang_deg)
        arch.location = (math.sin(rad) * 0.66, math.cos(rad) * 0.66, 0.84)
        arch.rotation_euler = (math.radians(90.0), 0.0, -rad)
        arch.scale = (0.85, 1.15, 0.6)
        arch.data.materials.append(mat)
        arch.parent = root

    # Collar drum + iconic smooth dome + finial
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.52, depth=0.22, location=(0.0, 0.0, 1.66))
    drum = bpy.context.active_object
    drum.name = "MazarDomeDrum"
    drum.data.materials.append(mat)
    drum.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=0.55, location=(0.0, 0.0, 1.78))
    dome = bpy.context.active_object
    dome.name = "MazarDome"
    bpy.ops.object.shade_smooth()
    dome.scale = (1.0, 1.0, 1.06)
    dome.data.materials.append(mat)
    dome.parent = root

    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.035, radius2=0.005, depth=0.34, location=(0.0, 0.0, 2.48))
    finial = bpy.context.active_object
    finial.name = "MazarFinial"
    finial.data.materials.append(mat)
    finial.parent = root

    # Soft champagne-gold architectural halo point light
    l_data = bpy.data.lights.new("MazarHaloLight", type="POINT")
    l_data.color = COL_CHAMPAGNE[:3]
    l_data.energy = 140.0
    l_data.shadow_soft_size = 1.6
    l_obj = bpy.data.objects.new("MazarHaloLight", l_data)
    bpy.context.collection.objects.link(l_obj)
    l_obj.location = (0.0, 0.0, 1.9)
    l_obj.parent = root
    return root


def build_ghanta_ghar() -> bpy.types.Object:
    """Translucent champagne-gold architectural light sculpture of Ghanta Ghar (Faisalabad Clock Tower)."""
    base_pos = project_onto_earth(FAISALABAD_POS, altitude=0.05)
    root = bpy.data.objects.new("GhantaGhar_Sculpture", None)
    bpy.context.collection.objects.link(root)
    root.location = base_pos

    mat = build_champagne_sculpture_material("GhantaGharGoldLight")

    # Stepped octagonal/square plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=1.18, depth=0.28, location=(0.0, 0.0, 0.14))
    plinth = bpy.context.active_object
    plinth.name = "GhantaPlinth"
    plinth.data.materials.append(mat)
    plinth.parent = root

    # Tall square Victorian/Indo-Saracenic tower shaft
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.25))
    shaft = bpy.context.active_object
    shaft.name = "GhantaShaft"
    shaft.scale = (0.76, 0.76, 1.98)
    shaft.data.materials.append(mat)
    shaft.parent = root

    # Balcony cornice ledge
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 2.28))
    cornice = bpy.context.active_object
    cornice.name = "GhantaCornice"
    cornice.scale = (0.98, 0.98, 0.14)
    cornice.data.materials.append(mat)
    cornice.parent = root

    # Illuminated 4-sided clock face chamber
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 2.68))
    clock_box = bpy.context.active_object
    clock_box.name = "GhantaClockChamber"
    clock_box.scale = (0.68, 0.68, 0.68)
    clock_box.data.materials.append(mat)
    clock_box.parent = root

    for ang_deg in (0, 90, 180, 270):
        rad = math.radians(ang_deg)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=28,
            radius=0.22,
            depth=0.04,
            location=(math.sin(rad) * 0.35, math.cos(rad) * 0.35, 2.68),
            rotation=(math.radians(90.0), 0.0, -rad),
        )
        dial = bpy.context.active_object
        dial.name = f"GhantaClockDial_{ang_deg}"
        dial.data.materials.append(mat)
        dial.parent = root

    # Domed canopy & spire
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.38, location=(0.0, 0.0, 3.12))
    cupola = bpy.context.active_object
    cupola.name = "GhantaCupola"
    bpy.ops.object.shade_smooth()
    cupola.scale = (1.0, 1.0, 1.25)
    cupola.data.materials.append(mat)
    cupola.parent = root

    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.04, radius2=0.005, depth=0.58, location=(0.0, 0.0, 3.74))
    spire = bpy.context.active_object
    spire.name = "GhantaSpire"
    spire.data.materials.append(mat)
    spire.parent = root

    # 8 glowing radial light avenues emanating from Ghanta Ghar (Faisalabad's iconic 8 bazaars)
    for i in range(8):
        ang = i * (math.pi / 4.0)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(math.cos(ang) * 3.6, math.sin(ang) * 3.6, 0.08))
        ray = bpy.context.active_object
        ray.name = f"FaisalabadBazaarRay_{i}"
        ray.scale = (5.8, 0.055, 0.025)
        ray.rotation_euler = (0.0, 0.0, ang)
        ray.data.materials.append(mat)
        ray.parent = root

    l_data = bpy.data.lights.new("GhantaHaloLight", type="POINT")
    l_data.color = COL_CHAMPAGNE[:3]
    l_data.energy = 180.0
    l_data.shadow_soft_size = 1.8
    l_obj = bpy.data.objects.new("GhantaHaloLight", l_data)
    bpy.context.collection.objects.link(l_obj)
    l_obj.location = (0.0, 0.0, 2.75)
    l_obj.parent = root
    return root


# ---------------------------------------------------------------------------
# 5. Flight Path, Wingtip Ribbon Trails, Geometry Nodes Stardust & Sakura Petals
# ---------------------------------------------------------------------------
def build_flight_curve() -> bpy.types.Object:
    """570-frame sweeping 3D Bezier flight arc: Karachi -> Cloud Glide -> Faisalabad -> Center Bloom."""
    curve_data = bpy.data.curves.new("FlightPathCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 64
    curve_data.use_path = True
    curve_data.path_duration = TOTAL_FRAMES

    spline = curve_data.splines.new("BEZIER")
    # Control points: (position, handle_left_offset, handle_right_offset)
    p0 = project_onto_earth(KARACHI_POS + Vector((-3.5, -3.5, 0.0)), altitude=2.2)
    p1 = project_onto_earth(KARACHI_POS + Vector((3.0, 2.5, 0.0)), altitude=4.6)
    p2 = project_onto_earth(Vector((-4.0, 8.5, 0.0)), altitude=6.4)
    p3 = project_onto_earth(Vector((8.5, 16.5, 0.0)), altitude=5.6)
    p4 = project_onto_earth(FAISALABAD_POS + Vector((-2.5, -1.5, 0.0)), altitude=4.4)
    p5 = project_onto_earth(FAISALABAD_POS + Vector((1.2, 1.5, 0.0)), altitude=7.6)

    waypoints = [
        (p0, Vector((-2.5, -2.5, -0.4)), Vector((3.8, 2.8, 1.4))),
        (p1, Vector((-3.5, -2.2, -0.8)), Vector((4.8, 3.2, 1.1))),
        (p2, Vector((-5.5, -3.0, 0.2)), Vector((6.2, 3.5, 0.0))),
        (p3, Vector((-5.0, -3.2, 0.4)), Vector((4.6, 3.0, -0.7))),
        (p4, Vector((-3.2, -2.2, 0.5)), Vector((2.2, 1.6, 1.2))),
        (p5, Vector((-1.4, -1.0, -1.2)), Vector((0.8, 0.6, 0.6))),
    ]

    spline.bezier_points.add(len(waypoints) - 1)
    for idx, (pos, hl, hr) in enumerate(waypoints):
        bp = spline.bezier_points[idx]
        bp.co = pos
        bp.handle_left_type = "FREE"
        bp.handle_right_type = "FREE"
        bp.handle_left = pos + hl
        bp.handle_right = pos + hr

    curve_obj = bpy.data.objects.new("FlightPath", curve_data)
    bpy.context.collection.objects.link(curve_obj)

    # Smooth path evaluation timing: gentle ease-out into screen center at frame 542
    curve_data.eval_time = 0.0
    curve_data.keyframe_insert("eval_time", frame=1)
    curve_data.eval_time = 118.0
    curve_data.keyframe_insert("eval_time", frame=120)
    curve_data.eval_time = 408.0
    curve_data.keyframe_insert("eval_time", frame=410)
    curve_data.eval_time = 515.0
    curve_data.keyframe_insert("eval_time", frame=515)
    curve_data.eval_time = float(TOTAL_FRAMES)
    curve_data.keyframe_insert("eval_time", frame=552)
    curve_data.eval_time = float(TOTAL_FRAMES)
    curve_data.keyframe_insert("eval_time", frame=TOTAL_FRAMES)

    return curve_obj


def build_wingtip_ribbon(flight_curve: bpy.types.Object) -> bpy.types.Object:
    """Luminous Makoto Shinkai comet ribbon trailing behind the origami plane."""
    ribbon_data = flight_curve.data.copy()
    ribbon_data.name = "CometRibbonData"
    ribbon_data.bevel_depth = 0.028
    ribbon_data.bevel_resolution = 4
    ribbon_data.use_fill_caps = True

    ribbon_obj = bpy.data.objects.new("CometTrailRibbon", ribbon_data)
    bpy.context.collection.objects.link(ribbon_obj)

    # Animate bevel_factor_start & bevel_factor_end to chase the plane smoothly
    ribbon_data.bevel_factor_start = 0.0
    ribbon_data.bevel_factor_end = 0.0
    ribbon_data.keyframe_insert("bevel_factor_start", frame=1)
    ribbon_data.keyframe_insert("bevel_factor_end", frame=1)

    ribbon_data.bevel_factor_start = 0.05
    ribbon_data.bevel_factor_end = 0.21
    ribbon_data.keyframe_insert("bevel_factor_start", frame=120)
    ribbon_data.keyframe_insert("bevel_factor_end", frame=120)

    ribbon_data.bevel_factor_start = 0.56
    ribbon_data.bevel_factor_end = 0.72
    ribbon_data.keyframe_insert("bevel_factor_start", frame=410)
    ribbon_data.keyframe_insert("bevel_factor_end", frame=410)

    ribbon_data.bevel_factor_start = 0.78
    ribbon_data.bevel_factor_end = 0.91
    ribbon_data.keyframe_insert("bevel_factor_start", frame=515)
    ribbon_data.keyframe_insert("bevel_factor_end", frame=515)

    ribbon_data.bevel_factor_start = 0.985
    ribbon_data.bevel_factor_end = 1.0
    ribbon_data.keyframe_insert("bevel_factor_start", frame=556)
    ribbon_data.keyframe_insert("bevel_factor_end", frame=556)

    ribbon_data.bevel_factor_start = 1.0
    ribbon_data.bevel_factor_end = 1.0
    ribbon_data.keyframe_insert("bevel_factor_start", frame=570)
    ribbon_data.keyframe_insert("bevel_factor_end", frame=570)

    # Emissive champagne-gold -> dusty-rose comet ribbon shader
    mat = bpy.data.materials.new("CometRibbonMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    add_sh = nt.nodes.new("ShaderNodeAddShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emit = nt.nodes.new("ShaderNodeEmission")

    tex = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tex.outputs["UV"], sep.inputs["Vector"])

    col_ramp = nt.nodes.new("ShaderNodeValToRGB")
    col_ramp.color_ramp.elements[0].position = 0.0
    col_ramp.color_ramp.elements[0].color = COL_DUSTY_ROSE
    col_ramp.color_ramp.elements[1].position = 0.85
    col_ramp.color_ramp.elements[1].color = COL_CHAMPAGNE
    nt.links.new(sep.outputs["X"], col_ramp.inputs["Fac"])

    emit.inputs["Strength"].default_value = 3.8
    nt.links.new(col_ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(trans.outputs["BSDF"], add_sh.inputs[0])
    nt.links.new(emit.outputs["Emission"], add_sh.inputs[1])
    nt.links.new(add_sh.outputs["Shader"], out.inputs["Surface"])

    ribbon_data.materials.append(mat)
    return ribbon_obj


def build_trail_instance_collection() -> bpy.types.Collection:
    """Create a hidden collection holding champagne stardust sparks & curved blush sakura petals."""
    col = bpy.data.collections.new("TrailParticlesCollection")
    bpy.context.scene.collection.children.link(col)

    # 1. Champagne Gold Stardust Spark
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.022, location=(0.0, 0.0, -50.0))
    spark = bpy.context.active_object
    spark.name = "StardustSpark"
    mat_spark = bpy.data.materials.new("StardustSparkMat")
    mat_spark.use_nodes = True
    nt = mat_spark.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = COL_CHAMPAGNE
    emit.inputs["Strength"].default_value = 11.0
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    spark.data.materials.append(mat_spark)

    # 2. Delicate Translucent Blush Sakura Petal (sculpted curved mesh)
    petal_mesh = bpy.data.meshes.new("SakuraPetalMesh")
    petal = bpy.data.objects.new("SakuraPetal", petal_mesh)
    petal.location = (0.0, 0.0, -50.0)
    bm = bmesh.new()
    v0 = bm.verts.new((0.0, -0.042, 0.004))
    v1 = bm.verts.new((-0.028, -0.006, 0.012))
    v2 = bm.verts.new((0.028, -0.006, 0.012))
    v3 = bm.verts.new((-0.024, 0.036, 0.002))
    v4 = bm.verts.new((0.0, 0.022, -0.003))  # signature sakura petal cleft notch
    v5 = bm.verts.new((0.024, 0.036, 0.002))
    bm.faces.new((v0, v2, v4, v1))
    bm.faces.new((v1, v4, v3))
    bm.faces.new((v4, v2, v5))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(petal_mesh)
    bm.free()

    mat_petal = bpy.data.materials.new("SakuraPetalMat")
    mat_petal.use_nodes = True
    pnt = mat_petal.node_tree
    pnt.nodes.clear()
    p_out = pnt.nodes.new("ShaderNodeOutputMaterial")
    p_bsdf = pnt.nodes.new("ShaderNodeBsdfPrincipled")
    set_socket(p_bsdf, ["Base Color"], COL_SOFT_BLUSH)
    set_socket(p_bsdf, ["Roughness"], 0.45)
    set_socket(p_bsdf, ["Subsurface Weight", "Subsurface"], 0.45)
    set_socket(p_bsdf, ["Emission Color", "Emission"], COL_DUSTY_ROSE)
    set_socket(p_bsdf, ["Emission Strength"], 2.4)
    pnt.links.new(p_bsdf.outputs["BSDF"], p_out.inputs["Surface"])
    petal.data.materials.append(mat_petal)

    for obj in (spark, petal):
        for existing_col in list(obj.users_collection):
            existing_col.objects.unlink(obj)
        col.objects.link(obj)
        obj.hide_render = True
        obj.hide_viewport = True

    return col


def add_geometry_nodes_trail(flight_curve: bpy.types.Object, particle_col: bpy.types.Collection) -> bpy.types.Object:
    """Blender 4.x Geometry Nodes particle stream: stardust sparks + tumbling sakura petals with curl drift."""
    gn_curve_data = flight_curve.data.copy()
    gn_curve_data.name = "GNParticleTrailCurve"
    gn_obj = bpy.data.objects.new("GN_StardustSakuraTrail", gn_curve_data)
    bpy.context.collection.objects.link(gn_obj)

    mod = gn_obj.modifiers.new(name="StardustSakuraGN", type="NODES")
    tree = bpy.data.node_groups.new("StardustSakuraTrailTree", "GeometryNodeTree")
    mod.node_group = tree

    # Blender 4.0+ NodeTree interface sockets
    tree.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    n_in = tree.nodes.new("NodeGroupInput")
    n_out = tree.nodes.new("NodeGroupOutput")

    # Trim curve to follow plane progress dynamically
    trim = tree.nodes.new("GeometryNodeTrimCurve")
    trim.mode = "FACTOR"
    trim.inputs["Start"].default_value = 0.0
    trim.inputs["End"].default_value = 0.01
    trim.inputs["Start"].keyframe_insert("default_value", frame=1)
    trim.inputs["End"].keyframe_insert("default_value", frame=1)

    trim.inputs["Start"].default_value = 0.04
    trim.inputs["End"].default_value = 0.21
    trim.inputs["Start"].keyframe_insert("default_value", frame=120)
    trim.inputs["End"].keyframe_insert("default_value", frame=120)

    trim.inputs["Start"].default_value = 0.52
    trim.inputs["End"].default_value = 0.72
    trim.inputs["Start"].keyframe_insert("default_value", frame=410)
    trim.inputs["End"].keyframe_insert("default_value", frame=410)

    trim.inputs["Start"].default_value = 0.76
    trim.inputs["End"].default_value = 0.91
    trim.inputs["Start"].keyframe_insert("default_value", frame=515)
    trim.inputs["End"].keyframe_insert("default_value", frame=515)

    trim.inputs["Start"].default_value = 0.99
    trim.inputs["End"].default_value = 1.0
    trim.inputs["Start"].keyframe_insert("default_value", frame=562)
    trim.inputs["End"].keyframe_insert("default_value", frame=562)

    resample = tree.nodes.new("GeometryNodeResampleCurve")
    resample.mode = "COUNT"
    resample.inputs["Count"].default_value = 420

    # Curl-like 3D turbulence offset driven by frame time
    pos_node = tree.nodes.new("GeometryNodeInputPosition")
    scene_time = tree.nodes.new("GeometryNodeInputSceneTime")

    noise_curl = tree.nodes.new("ShaderNodeTexNoise")
    noise_curl.noise_dimensions = "4D"
    noise_curl.inputs["Scale"].default_value = 0.55
    noise_curl.inputs["Detail"].default_value = 3.0

    time_slow = tree.nodes.new("ShaderNodeMath")
    time_slow.operation = "MULTIPLY"
    time_slow.inputs[1].default_value = 0.28

    sub_center = tree.nodes.new("ShaderNodeVectorMath")
    sub_center.operation = "SUBTRACT"
    sub_center.inputs[1].default_value = (0.5, 0.5, 0.5)

    scale_turb = tree.nodes.new("ShaderNodeVectorMath")
    scale_turb.operation = "SCALE"
    scale_turb.inputs["Scale"].default_value = 1.45

    set_pos = tree.nodes.new("GeometryNodeSetPosition")

    # Instance stardust sparks & sakura petals from collection
    col_info = tree.nodes.new("GeometryNodeCollectionInfo")
    col_info.inputs["Collection"].default_value = particle_col
    col_info.inputs["Separate Children"].default_value = True
    col_info.inputs["Reset Children"].default_value = True

    rand_scale = tree.nodes.new("FunctionNodeRandomValue")
    rand_scale.data_type = "FLOAT"
    rand_scale.inputs["Min"].default_value = 0.45
    rand_scale.inputs["Max"].default_value = 1.45

    inst = tree.nodes.new("GeometryNodeInstanceOnPoints")
    inst.inputs["Pick Instance"].default_value = True

    # Tumbling rotation on sakura petals
    rot_inst = tree.nodes.new("GeometryNodeRotateInstances")
    rot_vec = tree.nodes.new("ShaderNodeCombineXYZ")
    rot_mul = tree.nodes.new("ShaderNodeMath")
    rot_mul.operation = "MULTIPLY"
    rot_mul.inputs[1].default_value = 1.35

    realize = tree.nodes.new("GeometryNodeRealizeInstances")

    # Wire Geometry Nodes graph
    links = tree.links
    links.new(n_in.outputs["Geometry"], trim.inputs["Curve"])
    links.new(trim.outputs["Curve"], resample.inputs["Curve"])
    links.new(resample.outputs["Curve"], set_pos.inputs["Geometry"])

    links.new(pos_node.outputs["Position"], noise_curl.inputs["Vector"])
    links.new(scene_time.outputs["Seconds"], time_slow.inputs[0])
    links.new(time_slow.outputs["Value"], noise_curl.inputs["W"])
    links.new(noise_curl.outputs["Color"], sub_center.inputs[0])
    links.new(sub_center.outputs["Vector"], scale_turb.inputs[0])
    links.new(scale_turb.outputs["Vector"], set_pos.inputs["Offset"])

    links.new(set_pos.outputs["Geometry"], inst.inputs["Points"])
    links.new(col_info.outputs["Instances"], inst.inputs["Instance"])
    links.new(rand_scale.outputs["Value"], inst.inputs["Scale"])

    links.new(scene_time.outputs["Seconds"], rot_mul.inputs[0])
    links.new(rot_mul.outputs["Value"], rot_vec.inputs["X"])
    links.new(rot_mul.outputs["Value"], rot_vec.inputs["Z"])
    links.new(inst.outputs["Instances"], rot_inst.inputs["Instances"])
    links.new(rot_vec.outputs["Vector"], rot_inst.inputs["Rotation"])
    links.new(rot_inst.outputs["Instances"], realize.inputs["Geometry"])
    links.new(realize.outputs["Geometry"], n_out.inputs["Geometry"])

    return gn_obj


def build_climax_stardust_bloom(bloom_center: Vector, particle_col: bpy.types.Collection) -> bpy.types.Object:
    """Luminous golden-rose stardust burst at frames 520-570 centered cleanly at [0, 0] for WebGL handoff."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.05, location=bloom_center)
    bloom = bpy.context.active_object
    bloom.name = "ClimaxStardustBloom"

    mod = bloom.modifiers.new(name="ClimaxBloomGN", type="NODES")
    tree = bpy.data.node_groups.new("ClimaxBloomTree", "GeometryNodeTree")
    mod.node_group = tree

    tree.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    n_in = tree.nodes.new("NodeGroupInput")
    n_out = tree.nodes.new("NodeGroupOutput")

    # Convert sphere vertices to radial expanding stardust cloud
    pos = tree.nodes.new("GeometryNodeInputPosition")
    norm = tree.nodes.new("ShaderNodeVectorMath")
    norm.operation = "NORMALIZE"

    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2

    expand = tree.nodes.new("ShaderNodeValue")
    keyframe_value(expand, 1, 0.0)
    keyframe_value(expand, 518, 0.0)
    keyframe_value(expand, 545, 0.85)
    keyframe_value(expand, 570, 1.55)

    mul_r = tree.nodes.new("ShaderNodeMath")
    mul_r.operation = "MULTIPLY"

    scale_vec = tree.nodes.new("ShaderNodeVectorMath")
    scale_vec.operation = "SCALE"

    set_pos = tree.nodes.new("GeometryNodeSetPosition")

    col_info = tree.nodes.new("GeometryNodeCollectionInfo")
    col_info.inputs["Collection"].default_value = particle_col
    col_info.inputs["Separate Children"].default_value = True
    col_info.inputs["Reset Children"].default_value = True

    inst_scale = tree.nodes.new("ShaderNodeValue")
    keyframe_value(inst_scale, 1, 0.0)
    keyframe_value(inst_scale, 518, 0.0)
    keyframe_value(inst_scale, 536, 1.35)
    keyframe_value(inst_scale, 560, 0.95)
    keyframe_value(inst_scale, 570, 0.65)

    inst = tree.nodes.new("GeometryNodeInstanceOnPoints")
    inst.inputs["Pick Instance"].default_value = True
    realize = tree.nodes.new("GeometryNodeRealizeInstances")

    links = tree.links
    links.new(pos.outputs["Position"], norm.inputs[0])
    links.new(pos.outputs["Position"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], mul_r.inputs[0])
    links.new(expand.outputs["Value"], mul_r.inputs[1])
    links.new(norm.outputs["Vector"], scale_vec.inputs[0])
    links.new(mul_r.outputs["Value"], scale_vec.inputs["Scale"])

    links.new(n_in.outputs["Geometry"], set_pos.inputs["Geometry"])
    links.new(scale_vec.outputs["Vector"], set_pos.inputs["Offset"])
    links.new(set_pos.outputs["Geometry"], inst.inputs["Points"])
    links.new(col_info.outputs["Instances"], inst.inputs["Instance"])
    links.new(inst_scale.outputs["Value"], inst.inputs["Scale"])
    links.new(inst.outputs["Instances"], realize.inputs["Geometry"])
    links.new(realize.outputs["Geometry"], n_out.inputs["Geometry"])

    return bloom


# ---------------------------------------------------------------------------
# 6. Lighting, Cinema Camera (50mm, f/2.2 DoF, handheld drift), Compositor
# ---------------------------------------------------------------------------
def setup_lighting() -> None:
    # Low twilight horizon rim sun (warm dusty-rose / champagne)
    sun_data = bpy.data.lights.new("TwilightRimSun", type="SUN")
    sun_data.color = COL_DUSTY_ROSE[:3]
    sun_data.energy = 2.6
    sun_data.angle = math.radians(3.2)
    sun_obj = bpy.data.objects.new("TwilightRimSun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(78.0), math.radians(-14.0), math.radians(28.0))

    # Cool zenith fill light so white cotton paper catches soft twilight blue/ivory separation
    fill_data = bpy.data.lights.new("ZenithMoonFill", type="AREA")
    fill_data.color = hex_to_linear_rgba("#9EB6FF")[:3]
    fill_data.energy = 420.0
    fill_data.size = 24.0
    fill_obj = bpy.data.objects.new("ZenithMoonFill", fill_data)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.location = (-8.0, 6.0, 26.0)
    fill_obj.rotation_euler = (math.radians(18.0), math.radians(-15.0), 0.0)


def setup_plane_and_camera(
    scene: bpy.types.Scene,
    plane: bpy.types.Object,
    flight_curve: bpy.types.Object,
) -> tuple[bpy.types.Object, Vector]:
    # Attach origami plane to FlightPath via Follow Path constraint
    fp = plane.constraints.new(type="FOLLOW_PATH")
    fp.target = flight_curve
    fp.use_curve_follow = True
    fp.forward_axis = "FORWARD_Y"
    fp.up_axis = "UP_Z"

    # Graceful banking roll into turns (frames 1-515) leveling cleanly at handoff
    plane.rotation_mode = "XYZ"
    roll_keys = [
        (1, 0.0, 0.0),
        (85, math.radians(-14.0), math.radians(8.0)),
        (190, math.radians(16.0), math.radians(4.0)),
        (315, math.radians(-18.0), math.radians(-3.0)),
        (435, math.radians(11.0), math.radians(-8.0)),
        (515, 0.0, math.radians(6.0)),
        (548, 0.0, 0.0),
    ]
    for f, bank_y, pitch_x in roll_keys:
        plane.rotation_euler = (pitch_x, bank_y, 0.0)
        plane.keyframe_insert("rotation_euler", frame=f)

    # Evaluate final waypoint for exact center-frame climax bloom handoff
    final_pt = flight_curve.matrix_world @ flight_curve.data.splines[0].bezier_points[-1].co

    # Focus target Empty
    focus_empty = bpy.data.objects.new("CinemaFocusTarget", None)
    bpy.context.collection.objects.link(focus_empty)
    f_track = focus_empty.constraints.new(type="COPY_LOCATION")
    f_track.target = plane

    # Cinema Camera: 50mm lens, f/2.2 shallow Depth of Field
    cam_data = bpy.data.cameras.new("CinemaCamera")
    cam_data.lens = 50.0
    cam_data.clip_start = 0.05
    cam_data.clip_end = 1200.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = focus_empty
    cam_data.dof.aperture_fstop = 2.2

    cam = bpy.data.objects.new("CinemaCamera", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    # Camera smoothly tracks the flight with cinematic framing + subtle handheld micro-drift
    # Damping to exact dead-center [0, 0] lock on final_pt across frames 520-570
    cam_track = cam.constraints.new(type="TRACK_TO")
    cam_track.target = focus_empty
    cam_track.track_axis = "TRACK_NEGATIVE_Z"
    cam_track.up_axis = "UP_Y"

    # Sample plane world position across frames to bake silky cinema chase path + micro-drift
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for frame in range(1, TOTAL_FRAMES + 1, 6):
        scene.frame_set(frame)
        depsgraph.update()
        p_eval = plane.evaluated_get(depsgraph)
        p_world = p_eval.matrix_world.translation.copy()

        t = (frame - 1) / float(TOTAL_FRAMES - 1)
        handoff_blend = max(0.0, min(1.0, (frame - 505) / 48.0))
        handoff_smooth = handoff_blend * handoff_blend * (3.0 - 2.0 * handoff_blend)

        # Orbit offset shifts smoothly from low heroic 3/4 Karachi lift-off -> side cloud glide -> centered handoff
        chase_off = Vector(
            (
                -2.6 + 1.4 * math.sin(t * math.pi * 1.6),
                -3.4 - 0.8 * math.cos(t * math.pi),
                0.75 + 0.65 * math.sin(t * math.pi * 2.0),
            )
        )
        # Climax handoff offset: pull back slightly & angle slightly upward into pure starry midnight sky
        climax_off = Vector((0.0, -4.2, -0.35))
        offset = chase_off.lerp(climax_off, handoff_smooth)

        # Subtle handheld cinema micro-drift (damps cleanly to 0 during handoff)
        drift_amp = (1.0 - handoff_smooth) * 0.065
        drift = Vector(
            (
                math.sin(frame * 0.071) * drift_amp,
                math.cos(frame * 0.053) * drift_amp * 0.6,
                math.sin(frame * 0.097 + 1.2) * drift_amp * 0.8,
            )
        )

        cam.location = p_world + offset + drift
        cam.keyframe_insert("location", frame=frame)

    # Lock final frame cleanly at exact center
    scene.frame_set(TOTAL_FRAMES)
    cam.location = final_pt + Vector((0.0, -4.2, -0.35))
    cam.keyframe_insert("location", frame=TOTAL_FRAMES)
    scene.frame_set(1)

    return cam, final_pt


def setup_compositor(scene: bpy.types.Scene) -> None:
    """Subtle Makoto Shinkai twilight Fog Glow halation (tasteful, never blown-out neon)."""
    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()

    rl = nt.nodes.new("CompositorNodeRLayers")
    glare = nt.nodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    glare.threshold = 0.85
    glare.size = 7
    glare.mix = -0.62

    lens = nt.nodes.new("CompositorNodeLensdist")
    lens.inputs["Dispersion"].default_value = 0.003

    comp = nt.nodes.new("CompositorNodeComposite")

    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], lens.inputs["Image"])
    nt.links.new(lens.outputs["Image"], comp.inputs["Image"])


# ---------------------------------------------------------------------------
# Main Build & Render Orchestrator
# ---------------------------------------------------------------------------
def main() -> None:
    args = parse_args()
    clear_scene()
    scene = bpy.context.scene

    configure_render(scene, args)
    build_world(scene)
    build_earth_and_atmosphere(scene)
    build_volumetric_clouds(scene)

    plane, _ = build_origami_plane()
    build_mazar_e_quaid()
    build_ghanta_ghar()

    flight_curve = build_flight_curve()
    build_wingtip_ribbon(flight_curve)
    particle_col = build_trail_instance_collection()
    add_geometry_nodes_trail(flight_curve, particle_col)

    setup_lighting()
    _, climax_center = setup_plane_and_camera(scene, plane, flight_curve)
    build_climax_stardust_bloom(climax_center, particle_col)
    setup_compositor(scene)

    if args.save_blend:
        blend_path = str(Path(args.save_blend).resolve())
        os.makedirs(os.path.dirname(blend_path), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        print(f"[render_flight] Saved scene to {blend_path}")

    print(
        f"[render_flight] Rendering frames {scene.frame_start}..{scene.frame_end} "
        f"({scene.render.resolution_x}x{scene.render.resolution_y} @ {FPS}fps) -> {args.output_dir}"
    )
    bpy.ops.render.render(animation=True)
    print("[render_flight] Render complete.")


if __name__ == "__main__":
    main()
