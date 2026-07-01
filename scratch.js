const valueField = 'code';
const propsSelectionValue = 'tr';
const data = [
	{ label: 'Turkey', code: 'tr', inputConfig: { type: 'combobox' } },
	{ label: 'Germany', code: 'de', inputConfig: { type: 'combobox' } }
];

const getSelectionKey = (selection) => {
	if (selection && typeof selection === 'object' && valueField) {
		return selection[valueField]
	}
	return selection
}

const res = data.find((item) => getSelectionKey(item) === propsSelectionValue) || propsSelectionValue;
console.log(res);
