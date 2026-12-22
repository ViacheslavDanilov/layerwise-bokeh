# LayerWise demo container

Generate a synthetic video from one of four depth estimators and compare its all-in-focus,
bokeh, disparity, alpha, optical flow, and occlusion streams. The demo runs on CPU with
one background and seven foregrounds per estimator.

See [Deploy the demo as a container](../../docs/how-to/deploy-the-demo.md) to build and run it.
`compose.yaml` and `Caddyfile` here run it behind TLS on one server, and `nginx.conf` limits how
often one address may start a generation. `demo_api.py` admits up to `LAYERWISE_DEMO_CONCURRENCY`
generations at once and holds the others in a first-in-first-out line, which tells each visitor
how many are ahead.

[Set up the server](../../docs/how-to/set-up-the-server.md) uses the rest. `bootstrap.sh` turns
a fresh Ubuntu 24.04 or 26.04 server into a Docker host. `release.sh` loads an image, starts it and
restores the previous image if it does not answer. `ci-deploy.sh` is the one command that
GitHub's deploy key may run: it passes an image of this repository, named by digest, to
`release.sh` (`.github/workflows/deploy.yaml` builds and sends it). `.env.example` lists
the settings that `compose.yaml` reads. The image holds no library: you upload it to the server once, and
`compose.yaml` mounts it read-only.

## Sources and license

The demo data is for non-commercial research under CC BY-NC 4.0 (`cc-by-nc-4.0`).

- Foregrounds come from [MAGICK](https://ryanndagreat.github.io/MAGICK/) (Burgert et al.,
  CVPR 2024), licensed under CC BY-NC 4.0.
- The background comes from [BG-20k](https://github.com/JizhiziLi/GFM), released under MIT.
  Papers using it must cite Li et al., “Bridging Composite and Real: Towards End-to-end Deep
  Image Matting,” IJCV. Copyright for each image stays with its owner.
- The [Depth Anything V2 Large](https://github.com/DepthAnything/Depth-Anything-V2) weights
  used to prepare one library are licensed under CC BY-NC 4.0.

The application code is [MIT licensed](../../LICENSE).
