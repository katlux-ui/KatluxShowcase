export interface ICreatePresetParams {
	name: string
	base?: string | null
	cwd?: string
}

export interface ICreatePresetResult {
	presetName: string
	basePreset: string | null
	targetDir: string
	assetsDir: string
	componentsDir: string
	cssVarsFile: string
	hasAppDir: boolean
}

export function createPreset(params: ICreatePresetParams): ICreatePresetResult
