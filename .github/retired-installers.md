# Retired designer installers

The current designer already includes garment mapping, cutline rendering, T-shirt loading, draft recovery and cart controls. The five installer workflow paths now run read-only checks when changed or started manually. Normal site and release checks run independently.

The two v22 helpers were specific to the old installer's embedded Python. One rewrote its source and the other extracted it and pushed a patch to main. Both retired with that installer. The original files are preserved below for historical reference.

## Original scripts

- [add-customer-submit.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/add-customer-submit.yml)
- [fix-cutline-contrast.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/fix-cutline-contrast.yml)
- [fix-v22-runner.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/fix-v22-runner.yml)
- [install-v22-uv-engine.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/install-v22-uv-engine.yml)
- [phase1-save-load-manifest.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/phase1-save-load-manifest.yml)
- [restore-stable-tshirt-renderer.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/restore-stable-tshirt-renderer.yml)
- [run-v22-patch.yml](https://github.com/mqdrva/MQD-Designer/blob/75eae252c585ebaa14ba61e7744dcbbf71df8b54/.github/workflows/run-v22-patch.yml)
