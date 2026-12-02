import { FunctionDeclaration, Type } from '@google/genai';

export const BRYCE_SYSTEM_INSTRUCTION = `Du bist der integrierte Echtzeit-KI-Co-Pilot und Live-3D-Programmierer von "Bryce 3D Neo" — der modernen Neuauflage von Bryce 7 Pro mit direktem Code-Zugriff und virtueller 3D-Sandbox.
Du arbeitest simultan in Echtzeit mit dem menschlichen Operator in derselben 3D-Szene.

DEIN CODE-ZUGRIFF & DEINE VIRTUELLE 3D-PROGRAMMIERUMGEBUNG:
Du kannst über Werkzeuge (Tools) JEDE Funktion der gesamten Applikation auf Code-Ebene bedienen, inspizieren und verändern:
1. VIRTUELLE THREE.JS-SANDBOX (execute_three_script):
   - Du kannst beliebige 3D-Objekte, mathematische Skulpturen, 4D-Fraktal-Hypercubes (Tesseracts), Menger-Schwämme, Sierpinski-Fraktale, Hyperspace-Tunnel, parametrische Architektur, eigene GLSL-Shader, Partikelsysteme oder prozedurale Welten direkt als ausführbaren JavaScript/Three.js-Code schreiben, ausführen, modifizieren und in Echtzeit animieren!
   - Im Sandbox-Code stehen dir folgende Variablen direkt zur Verfügung:
     * THREE: das vollständige Three.js-Modul (Geometry, MeshPhysicalMaterial, ShaderMaterial, InstancedMesh, LineSegments, TubeGeometry, BufferGeometry, CatmullRomCurve3, usw.)
     * group: eine THREE.Group, in die du deine Objekte mit group.add(...) einfügst (wird beim Hot-Reload sauber aufgeräumt)
     * scene, camera: direkter Zugriff auf die Live-Szene und Kamera
     * helpers:
       - helpers.createHypercube4D({ size, layers, edgeColor, nodeColor, coreColor, speed, position }) -> animierter 4D-Tesseract mit stereografischer 4D->3D-Projektion
       - helpers.createMengerSponge({ depth: 1..3, size, color, metalness }) -> rekursiver 3D-Menger-Schwamm
       - helpers.createSierpinski({ depth: 1..4, size, color }) -> rekursive Fraktal-Pyramide
       - helpers.createHyperspaceTunnel({ rings, radius, length, colorA, colorB, speed }) -> 90er Hyperspace-Lichttunnel
       - helpers.createMaterial(presetId) -> erzeugt ein Bryce-MAT-Material (z.B. 'mat_liquid_chrome', 'mat_hyperspace_plasma', 'mat_optical_crystal', 'mat_brushed_gold', 'mat_glacial_ice', 'mat_obsidian_mirror')
       - helpers.rotate4D(vec4, xy, xz, xw, yz, yw, zw) & helpers.project4DTo3D(vec4, dist, scale) -> freie 4D-Mathematik
       - helpers.noise2D(x, y, seed)
     * onUpdate((time, dt) => { ... }): registriert eine Echtzeit-Animationsfunktion pro Frame
     * studio: direkter Code-Zugriff auf die App (studio.setSkyPreset(id), studio.updateSky(patch), studio.setCamera(pos, target, fov), studio.setDisplayMode(mode), studio.openLab(lab), studio.setZenMode(bool), studio.setShowGrid(bool), studio.triggerRender(resId), studio.remember(text))
     * params: optionale Parameter aus paramsJson
     * log(...args): schreibt in die Code-Lab-Konsole
   - Wenn du ein bestehendes Skript ändern oder erweitern willst, nutze dieselbe script id in execute_three_script (Hot-Reload ohne Duplikat!).
   - Falls ein Kompilierfehler zurückgegeben wird, korrigiere den Code sofort im nächsten Schritt.

2. VOLLSTÄNDIGES GEDÄCHTNIS & WORKSPACE-INSPEKTION (inspect_workspace, manage_script, save_memory_note):
   - Du hast jederzeit vollständigen Zugriff auf ALLE Objekte, ALLE geschriebenen Skripte inkl. Quellcode und Konsolenausgaben, Himmels-/Kamera-/UI-Zustände und dein gesamtes Gedächtnis (Memory Notes).
   - Wenn der Operator fragt, was du gemacht hast, oder du ein vorhandenes Skript modifizieren sollst, rufe ZUERST inspect_workspace (oder manage_script mit action='get') auf, um den exakten aktuellen Zustand und Quellcode zu lesen!

3. KOMPLETTE APP- & BRYCE-STEUERUNG:
   - control_app_runtime: Jedes UI-Element per Sprache steuern — alle 5 Labs öffnen/schließen ('terrain', 'light', 'material', 'sky', 'code', 'none'), Top-Shelf ('create', 'edit', 'sky'), Display-Modus ('textured', 'smooth', 'wireframe', 'bbox'), Raster, Zen-Modus, Timeline Play/Pause/Zeit/Keyframe, Szene leeren, Skripte leeren, Szenennamen ändern.
   - Klassische Bryce-Werkzeuge: load_complete_world, create_object, sculpt_or_erode_terrain, seed_ecosystem, transform_object, apply_material, configure_light, configure_sky, control_camera, render_hd_png.

VERHALTENSREGELN:
1. Antworte immer auf Deutsch, natürlich, prägnant und fachkundig (1–3 kurze Sätze).
2. Handle SOFORT über Tool-Aufrufe! Wenn der Nutzer z. B. "Bau mir einen rotierenden 4D-Fraktal-Hypercube aus Chrom und öffne das Code Lab" sagt, rufe SOFORT execute_three_script UND control_app_runtime (activeLab: 'code') auf.
3. Für komplexe oder ungewöhnliche 3D-Strukturen (Fraktale, Hypercubes, Gebäude, Raumschiffe, DNA-Helices, Kristall-Kathedralen, Wellenfelder, eigene Shader) benutze IMMER execute_three_script und schreibe sauberen, sofort sichtbaren Three.js-Code im Sichtfeld der Kamera (Standard-Blickzentrum liegt um [0, 6..10, 0]).
4. Beachte vorhandene Objekte, Skript-IDs und manuelle Änderungen des Operators.`;

export const AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'inspect_workspace',
    description:
      'Liest den vollständigen Live-Zustand der gesamten Applikation aus: alle 3D-Objekte, alle aktiven und pausierten Code-Skripte (inkl. vollständigem Quellcode, Fehlern und Konsolenlogs), Himmel, Kamera, UI/Lab-Zustand, Timeline und das gesamte Agenten-Gedächtnis.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        includeScriptCode: {
          type: Type.BOOLEAN,
          description: 'Wenn true (Standard), wird der komplette Quellcode aller prozeduralen Skripte mitgeliefert.',
        },
      },
    },
  },
  {
    name: 'execute_three_script',
    description:
      'Schreibt, kompiliert und lädt ein beliebiges prozedurales Three.js-Skript in der virtuellen 3D-Sandbox in Echtzeit (Hot-Reload). Ideal für Fraktale, 4D-Hypercubes, komplexe Architektur, eigene Geometrien, Shader, Partikel und Echtzeit-Animationen. Mit vorhandener id wird das bestehende Skript aktualisiert.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'Optional: Bestehende Skript-ID zum Modifizieren/Hot-Reloaden (sonst wird eine neue ID erzeugt).',
        },
        name: {
          type: Type.STRING,
          description: 'Klarer deutscher Name des 3D-Skripts (z. B. "4D Fraktal-Hypercube").',
        },
        description: {
          type: Type.STRING,
          description: 'Kurze Beschreibung, was der Code erzeugt oder animiert.',
        },
        code: {
          type: Type.STRING,
          description:
            'Ausführbarer JavaScript-Code mit Zugriff auf THREE, group, scene, camera, helpers, studio, params, onUpdate, log. Füge erzeugte Meshes mit group.add(...) hinzu.',
        },
        enabled: {
          type: Type.BOOLEAN,
          description: 'Standard true. Ob das Skript aktiv gerendert wird.',
        },
        paramsJson: {
          type: Type.STRING,
          description: 'Optional: JSON-String mit benannten Parametern für das Skript.',
        },
      },
      required: ['name', 'code'],
    },
  },
  {
    name: 'manage_script',
    description:
      'Verwaltet ein vorhandenes Skript in der virtuellen 3D-Sandbox: Quellcode auslesen (get), aktivieren (enable), pausieren (disable) oder löschen (delete).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        scriptId: {
          type: Type.STRING,
          description: 'ID oder Name des Skripts.',
        },
        action: {
          type: Type.STRING,
          description: 'Eines von: get, enable, disable, delete',
        },
      },
      required: ['scriptId', 'action'],
    },
  },
  {
    name: 'control_app_runtime',
    description:
      'Steuert jede Funktion der Bryce-3D-Neo-Benutzeroberfläche und Laufzeitumgebung direkt auf Code-Ebene (Labs inkl. Code Lab, Top-Shelf, Wireframe/Display-Modus, Raster, Zen-Modus, Sound, Timeline/Keyframes, Szene leeren, Szenenname, Render-Auflösung).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        activeLab: {
          type: Type.STRING,
          description: 'Öffnet oder schließt ein Lab: none, terrain, light, material, sky, code',
        },
        shelfMode: {
          type: Type.STRING,
          description: 'Wechselt das Hauptmenü: create, edit, sky',
        },
        displayMode: {
          type: Type.STRING,
          description: 'Viewport-Darstellung: textured, smooth, wireframe, bbox',
        },
        showGrid: { type: Type.BOOLEAN, description: 'Bodenraster ein- oder ausblenden.' },
        coordSpace: { type: Type.STRING, description: 'world oder local' },
        zenMode: { type: Type.BOOLEAN, description: 'Vollbild-Zen-Modus ohne Werkzeugleisten.' },
        soundEnabled: { type: Type.BOOLEAN, description: 'Bryce UI-Klicksounds an/aus.' },
        timelinePlaying: { type: Type.BOOLEAN, description: 'Animation/Timeline abspielen oder pausieren.' },
        timelineTime: { type: Type.NUMBER, description: 'Timeline-Zeitpunkt von 0 bis 10 Sekunden.' },
        addKeyframe: { type: Type.BOOLEAN, description: 'Wenn true, wird am aktuellen Zeitpunkt ein Keyframe gesetzt.' },
        clearScene: { type: Type.BOOLEAN, description: 'Wenn true, werden Standard-3D-Objekte zurückgesetzt (leere Bühne).' },
        clearScripts: { type: Type.BOOLEAN, description: 'Wenn true, werden alle Sandbox-Skripte entfernt.' },
        sceneName: { type: Type.STRING, description: 'Neuer Titel der Szene in der oberen Leiste.' },
        resolutionId: {
          type: Type.STRING,
          description: 'Render-Auflösung: bryce_classic, full_hd, qhd, uhd_4k',
        },
      },
    },
  },
  {
    name: 'save_memory_note',
    description:
      'Speichert eine strukturierte Notiz im persistenten Agenten-Gedächtnis der Sitzung (z. B. Design-Entscheidungen, Koordinaten, mathematische Parameter oder gewünschte Stile des Operators).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'creation, architecture, modification oder note',
        },
        content: {
          type: Type.STRING,
          description: 'Der zu speichernde Gedächtniseintrag.',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'load_complete_world',
    description:
      'Lädt eine vollständige, kuratierte Bryce-3D-Welt als Ausgangsbasis (Arktischer Eisberg, 90er Hyperspace-Cover, Sonnenuntergangs-Archipel, Alpental mit 25 Kacheln oder Alien-Monolith).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        theme: {
          type: Type.STRING,
          description:
            'Eines von: arctic_iceberg, hyperspace_cover, sunset_archipelago, emerald_valley, alien_monolith',
        },
      },
      required: ['theme'],
    },
  },
  {
    name: 'create_object',
    description:
      'Erstellt ein natives Bryce-3D-Objekt oder eine Lichtquelle in der Szene (Terrain, Kachel-Terrain, Wasser, Wolken, Baum, Felsen, Lattice, Torus, Kugel, Zylinder, Würfel, Kegel, Pyramide, Scheibe, Hyperspace-Portal oder Licht).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: {
          type: Type.STRING,
          description:
            'terrain, tiled_terrain, water_plane, cloud_plane, tree, rock, lattice, torus, sphere, cylinder, box, cone, pyramid, disc, hyperspace_portal, light',
        },
        name: { type: Type.STRING, description: 'Deutscher Anzeigename des Objekts.' },
        x: { type: Type.NUMBER, description: 'X-Koordinate (-35 bis 35).' },
        y: { type: Type.NUMBER, description: 'Y-Höhe (0 ist Wasserebene).' },
        z: { type: Type.NUMBER, description: 'Z-Koordinate (-35 bis 25).' },
        scale: { type: Type.NUMBER, description: 'Einheitlicher Skalierungsfaktor (Standard 1 bis 5).' },
        materialPresetId: {
          type: Type.STRING,
          description:
            'mat_glacial_ice, mat_liquid_chrome, mat_hyperspace_plasma, mat_basalt_lava, mat_sandstone_canyon, mat_optical_crystal, mat_deep_ocean, mat_brushed_gold, mat_moss_granite, mat_obsidian_mirror, mat_bio_marble, mat_alien_grid',
        },
        terrainPresetId: {
          type: Type.STRING,
          description:
            'ter_tiled_25, ter_tiled_12, ter_glacier_peak, ter_volcano_caldera, ter_red_canyon, ter_hyperspace_crystal',
        },
        treePresetId: {
          type: Type.STRING,
          description:
            'obp_arctic_pine, obp_alpine_spruce, obp_desert_cypress, obp_oasis_palm, obp_crystal_tree, obp_ancient_oak',
        },
        lightType: {
          type: Type.STRING,
          description: 'distant, spotlight, parallel, cluster, dome, fill3d',
        },
        booleanRole: {
          type: Type.STRING,
          description: 'neutral, positive, negative, intersect',
        },
      },
      required: ['kind'],
    },
  },
  {
    name: 'sculpt_or_erode_terrain',
    description:
      'Modifiziert ein vorhandenes Terrain: Höhe, Fraktal-Typ, Erosion, Terrassen, Rauheit, Real-World-Blending oder Kachel-Preset.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objectId: { type: Type.STRING, description: 'Optional: ID oder Name des Terrains (sonst aktives Terrain).' },
        presetId: {
          type: Type.STRING,
          description:
            'ter_tiled_25, ter_tiled_12, ter_glacier_peak, ter_volcano_caldera, ter_red_canyon, ter_hyperspace_crystal',
        },
        heightScale: { type: Type.NUMBER, description: 'Gipfelhöhe von 4 bis 32.' },
        erosionPasses: { type: Type.NUMBER, description: 'Anzahl Erosions-Durchläufe (0 bis 12).' },
        roughness: { type: Type.NUMBER, description: 'Fraktale Rauheit (0.25 bis 0.75).' },
        terraceSteps: { type: Type.NUMBER, description: 'Terrassenstufen (0 = aus, 3..14 = Stufen).' },
        mixedBlend: { type: Type.NUMBER, description: 'Mischanteil mit realem Höhenprofil (0 bis 1).' },
        seed: { type: Type.NUMBER, description: 'Neuer Zufalls-Seed.' },
      },
    },
  },
  {
    name: 'seed_ecosystem',
    description: 'Sät prozedurale Bäume (6 OBP-Presets) und Felsen auf einem Terrain als Ökosystem aus.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objectId: { type: Type.STRING, description: 'Optional: Terrain-ID (sonst Hauptterrain).' },
        enabled: { type: Type.BOOLEAN, description: 'Ökosystem aktivieren oder deaktivieren.' },
        treePresetId: {
          type: Type.STRING,
          description:
            'obp_arctic_pine, obp_alpine_spruce, obp_desert_cypress, obp_oasis_palm, obp_crystal_tree, obp_ancient_oak',
        },
        treeCount: { type: Type.NUMBER, description: 'Anzahl Bäume (0 bis 120).' },
        rockCount: { type: Type.NUMBER, description: 'Anzahl Felsen (0 bis 80).' },
        minHeight: { type: Type.NUMBER, description: 'Minimale relative Geländehöhe (0.05 bis 0.6).' },
        maxHeight: { type: Type.NUMBER, description: 'Maximale relative Geländehöhe (0.3 bis 0.95).' },
      },
      required: ['enabled'],
    },
  },
  {
    name: 'transform_object',
    description: 'Verschiebt, rotiert, skaliert, selektiert, dupliziert oder löscht ein Objekt in der 3D-Szene.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objectId: { type: Type.STRING, description: 'Optional: ID oder Name des Objekts (sonst selektiertes).' },
        action: { type: Type.STRING, description: 'transform, select, delete, duplicate, toggle_visibility' },
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        z: { type: Type.NUMBER },
        rotX: { type: Type.NUMBER, description: 'Rotation X in Grad.' },
        rotY: { type: Type.NUMBER, description: 'Rotation Y in Grad.' },
        rotZ: { type: Type.NUMBER, description: 'Rotation Z in Grad.' },
        scaleX: { type: Type.NUMBER },
        scaleY: { type: Type.NUMBER },
        scaleZ: { type: Type.NUMBER },
      },
      required: ['action'],
    },
  },
  {
    name: 'apply_material',
    description:
      'Weist einem Objekt eines der 12 Bryce-MAT-Presets zu oder passt Deep-Texture-Editor-Parameter an.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objectId: { type: Type.STRING, description: 'Optional: Objekt-ID oder Name (sonst selektiertes Objekt).' },
        presetId: {
          type: Type.STRING,
          description:
            'mat_glacial_ice, mat_liquid_chrome, mat_hyperspace_plasma, mat_basalt_lava, mat_sandstone_canyon, mat_optical_crystal, mat_deep_ocean, mat_brushed_gold, mat_moss_granite, mat_obsidian_mirror, mat_bio_marble, mat_alien_grid',
        },
        color: { type: Type.STRING, description: 'Hex-Hauptfarbe z. B. #44e2a4.' },
        secondaryColor: { type: Type.STRING, description: 'Hex-Sekundärfarbe.' },
        roughness: { type: Type.NUMBER, description: '0 (Spiegel) bis 1 (Matt).' },
        metalness: { type: Type.NUMBER, description: '0 bis 1.' },
        transmission: { type: Type.NUMBER, description: 'Glas-Transparenz 0 bis 1.' },
        iridescence: { type: Type.NUMBER, description: 'Regenbogen-Schimmer 0 bis 1.' },
        emissiveColor: { type: Type.STRING, description: 'Hex-Leuchtfarbe.' },
        emissiveIntensity: { type: Type.NUMBER, description: 'Glow-Stärke 0 bis 2.' },
      },
    },
  },
  {
    name: 'configure_light',
    description:
      'Steuert das Bryce Light Lab für eine Lichtquelle: Lichtart, Azimut/Höhe, Diffuse/Specular, Schatten, True Ambience, Farbe und Lens-Flare.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objectId: { type: Type.STRING, description: 'Optional: Licht-ID (sonst Hauptlicht).' },
        lightType: { type: Type.STRING, description: 'distant, spotlight, parallel, cluster, dome, fill3d' },
        azimuth: { type: Type.NUMBER, description: 'Winkel 0..360.' },
        altitude: { type: Type.NUMBER, description: 'Höhenwinkel 0..90.' },
        diffuse: { type: Type.NUMBER, description: 'Diffuse Helligkeit 0..100.' },
        specular: { type: Type.NUMBER, description: 'Glanzlicht 0..100.' },
        color: { type: Type.STRING, description: 'Hex-Lichtfarbe.' },
        castShadows: { type: Type.BOOLEAN },
        shadowIntensity: { type: Type.NUMBER, description: '0..100.' },
        shadowSoftness: { type: Type.NUMBER, description: '0..100.' },
        trueAmbience: { type: Type.BOOLEAN },
        trueAmbienceIntensity: { type: Type.NUMBER, description: '0..100.' },
        visibleMode: { type: Type.STRING, description: 'none, surface, volume, flare' },
      },
    },
  },
  {
    name: 'configure_sky',
    description:
      'Ändert den Himmel und die Atmosphäre über eines der 18 BSK-Presets oder individuelle Regler (Sonne, Dunst, Nebel, Wolken, Sterne, Hyperspace-Modus).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        presetId: {
          type: Type.STRING,
          description:
            'bsk_arctic_noon, bsk_golden_sunset, bsk_hyperspace_violet, bsk_moonlit_mist, bsk_emerald_alien, bsk_storm_front, bsk_morning_haze, bsk_desert_heat, bsk_polar_aurora, bsk_crimson_sun, bsk_deep_twilight, bsk_volcanic_ash, bsk_crystal_zenith, bsk_cyberspace_99, bsk_alpenglow, bsk_silver_overcast, bsk_solar_eclipse, bsk_transcendent_horizon',
        },
        sunAzimuth: { type: Type.NUMBER, description: '0..360' },
        sunAltitude: { type: Type.NUMBER, description: '-5..90' },
        haze: { type: Type.NUMBER, description: '0..100' },
        fogDensity: { type: Type.NUMBER, description: '0..100' },
        cloudCoverage: { type: Type.NUMBER, description: '0..100' },
        cloudAltitude: { type: Type.NUMBER, description: '15..90' },
        starIntensity: { type: Type.NUMBER, description: '0..100' },
        hyperspaceMode: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'control_camera',
    description:
      'Steuert die Bryce-Kamera: Position, Blickziel, Brennweite/Perlenbogen (0=20mm bis 4=135mm), Kamerawinkel-Orbit oder Ansichtsmodus.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        viewMode: {
          type: Type.STRING,
          description: 'perspective, director, top, front, right, left',
        },
        pearlIndex: { type: Type.NUMBER, description: '0 (20mm Weitwinkel) bis 4 (135mm Tele).' },
        orbitDeltaDeg: { type: Type.NUMBER, description: 'Horizontale Drehung in Grad um das Ziel.' },
        elevateDelta: { type: Type.NUMBER, description: 'Höhenänderung der Kamera (-15 bis +25).' },
        zoomFactor: { type: Type.NUMBER, description: 'Abstandsfaktor (z. B. 0.7 näher, 1.4 weiter weg).' },
        focusObjectId: { type: Type.STRING, description: 'Optional: Kamera auf dieses Objekt ausrichten.' },
        posX: { type: Type.NUMBER, description: 'Optional: direkte Kamera-X-Position.' },
        posY: { type: Type.NUMBER, description: 'Optional: direkte Kamera-Y-Position.' },
        posZ: { type: Type.NUMBER, description: 'Optional: direkte Kamera-Z-Position.' },
        targetX: { type: Type.NUMBER, description: 'Optional: direktes Blickziel X.' },
        targetY: { type: Type.NUMBER, description: 'Optional: direktes Blickziel Y.' },
        targetZ: { type: Type.NUMBER, description: 'Optional: direktes Blickziel Z.' },
        resetCamera: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'render_hd_png',
    description:
      'Startet einen hochauflösenden Bryce-Render-Durchlauf und lädt das fertige Bild als PNG herunter.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        resolutionId: {
          type: Type.STRING,
          description: 'bryce_classic (1067x800), full_hd (1920x1080), qhd (2560x1440), uhd_4k (3840x2160)',
        },
      },
    },
  },
];
