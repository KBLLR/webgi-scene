import {
    ViewerApp,
    AssetManagerPlugin,
    GBufferPlugin,
    timeout,
    ProgressivePlugin,
    TonemapPlugin,
    SSRPlugin,
    SSAOPlugin,
    DiamondPlugin,
    FrameFadePlugin,
    GLTFAnimationPlugin,
    GroundPlugin,
    BloomPlugin,
    TemporalAAPlugin,
    AnisotropyPlugin,
    GammaCorrectionPlugin,

    addBasePlugins,
    ITexture, TweakpaneUiPlugin, AssetManagerBasicPopupPlugin, CanvasSnipperPlugin,

    IViewerPlugin, FileTransferPlugin,

    // Color, // Import THREE.js internals
    // Texture, // Import THREE.js internals
} from "webgi";
import { OrthographicCamera, Vector3, Vector3Tuple } from "three";
import { CameraController } from "webgi/core/threejs/CameraController";
import "./styles.css";

const ORCHESTRATOR_MODEL_PATHS = [
    "./orchestrator/orchestrator.glb",
    "./orchestrator/orchestrator.gltf",
];

const DEFAULT_FRUSTUM_SIZE = 10;
const CAMERA_DISTANCE_MULTIPLIER = 1.5;

function getRendererAspect(viewer: ViewerApp): number {
    const size = viewer.renderer.renderSize;
    return size.y === 0 ? 1 : size.x / size.y;
}

function configureOrthographicCamera(viewer: ViewerApp): CameraController {
    const aspect = getRendererAspect(viewer);
    const halfHeight = DEFAULT_FRUSTUM_SIZE / 2;
    const halfWidth = halfHeight * aspect;

    const orthographicCamera = new OrthographicCamera(
        -halfWidth,
        halfWidth,
        halfHeight,
        -halfHeight,
        0.01,
        1000,
    );

    orthographicCamera.position.set(5, 5, 5);
    orthographicCamera.lookAt(0, 0, 0);

    const cameraController = viewer.createCamera(orthographicCamera) as CameraController;
    viewer.scene.activeCamera = cameraController;
    cameraController.activateMain(true);

    cameraController.setCameraOptions({
        type: "OrthographicCamera",
        frustumSize: DEFAULT_FRUSTUM_SIZE,
        controlsMode: "orbit",
        aspect: "auto",
        zoom: 1,
        position: orthographicCamera.position.toArray() as Vector3Tuple,
        target: [0, 0, 0],
        left: orthographicCamera.left,
        right: orthographicCamera.right,
        top: orthographicCamera.top,
        bottom: orthographicCamera.bottom,
    });

    return cameraController;
}

function updateOrthographicFrustum(viewer: ViewerApp, controller: CameraController): void {
    const options = controller.getCameraOptions();

    if (options.type !== "OrthographicCamera") {
        return;
    }

    const aspect = getRendererAspect(viewer);
    const frustumSize = options.frustumSize ?? DEFAULT_FRUSTUM_SIZE;
    const halfHeight = frustumSize / 2;
    const halfWidth = halfHeight * aspect;

    controller.setCameraOptions({
        type: "OrthographicCamera",
        frustumSize,
        left: -halfWidth,
        right: halfWidth,
        top: halfHeight,
        bottom: -halfHeight,
        aspect: "auto",
    });

    viewer.setDirty();
}

function fitOrthographicCameraToScene(viewer: ViewerApp, controller: CameraController): void {
    const bounds = viewer.scene.getModelBounds(true, true);

    if (bounds.isEmpty()) {
        return;
    }

    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z);
    const distance = Math.max(maxDimension * CAMERA_DISTANCE_MULTIPLIER, DEFAULT_FRUSTUM_SIZE);

    const offset = new Vector3(distance, distance, distance);
    controller.position = center.clone().add(offset);
    controller.target = center.clone();
    controller.refreshTarget(distance);

    const aspect = getRendererAspect(viewer);
    const frustumSize = distance * 2;
    const halfHeight = frustumSize / 2;
    const halfWidth = halfHeight * aspect;

    controller.setCameraOptions({
        type: "OrthographicCamera",
        frustumSize,
        left: -halfWidth,
        right: halfWidth,
        top: halfHeight,
        bottom: -halfHeight,
        aspect: "auto",
        zoom: 1,
        controlsMode: "orbit",
        position: controller.position.toArray() as Vector3Tuple,
        target: controller.target.toArray() as Vector3Tuple,
    });

    viewer.setDirty();
}

async function loadOrchestratorModel(viewer: ViewerApp): Promise<boolean> {
    for (const modelPath of ORCHESTRATOR_MODEL_PATHS) {
        try {
            await viewer.load(modelPath);
            return true;
        } catch (error) {
            console.warn(`Unable to load ${modelPath}.`, error);
        }
    }

    console.warn(
        "Upload orchestrator.glb or orchestrator.gltf (with an optional maps folder for textures) to public/orchestrator before starting the viewer.",
    );

    return false;
}

async function setupViewer(){

    // Initialize the viewer
    const viewer = new ViewerApp({
        canvas: document.getElementById('webgi-canvas') as HTMLCanvasElement,
    })

    viewer.renderer.renderScale = Math.min(window.devicePixelRatio, 2)

    // Add plugins individually.
    // await viewer.addPlugin(GBufferPlugin)
    // await viewer.addPlugin(new ProgressivePlugin(32))
    // await viewer.addPlugin(new TonemapPlugin(!viewer.useRgbm))
    // await viewer.addPlugin(GammaCorrectionPlugin)
    // await viewer.addPlugin(SSRPlugin)
    // await viewer.addPlugin(SSAOPlugin)
    // await viewer.addPlugin(DiamondPlugin)
    // await viewer.addPlugin(FrameFadePlugin)
    // await viewer.addPlugin(GLTFAnimationPlugin)
    // await viewer.addPlugin(GroundPlugin)
    // await viewer.addPlugin(BloomPlugin)
    // await viewer.addPlugin(TemporalAAPlugin)
    // await viewer.addPlugin(AnisotropyPlugin)
    // and many more...

    // or use this to add all main ones at once.
    await addBasePlugins(viewer) // check the source: https://codepen.io/repalash/pen/JjLxGmy for the list of plugins added.

    // Required for downloading files from the UI
    await viewer.addPlugin(FileTransferPlugin)

    // Add more plugins not available in base, like CanvasSnipperPlugin which has helpers to download an image of the canvas.
    await viewer.addPlugin(CanvasSnipperPlugin)

    const orthographicCamera = configureOrthographicCamera(viewer)
    updateOrthographicFrustum(viewer, orthographicCamera)
    window.addEventListener("resize", () => updateOrthographicFrustum(viewer, orthographicCamera))

    const modelLoaded = await loadOrchestratorModel(viewer)

    if (modelLoaded) {
        fitOrthographicCameraToScene(viewer, orthographicCamera)
    }

    // Load an environment map if not set in the glb file
    // await viewer.setEnvironmentMap("./assets/environment.hdr");

    // Add some UI for tweak and testing.
    const uiPlugin = await viewer.addPlugin(TweakpaneUiPlugin)
    // Add plugins to the UI to see their settings.
    uiPlugin.setupPlugins<IViewerPlugin>(TonemapPlugin, CanvasSnipperPlugin)

}

setupViewer()
