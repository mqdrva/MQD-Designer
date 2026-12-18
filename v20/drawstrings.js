// Trim has no print zone. The customer can choose the cord stock without
// changing a fabric color, adding an artwork layer or tinting metal tips.
const WHITE = '#FFFFFF', BLACK = '#000000';
const cords = new Map([
  ['fleece-hoodie', ['MQD_Hoodie_Drawstrings']],
  ['hooded-long-sleeve', ['MQD_Hooded_Long_Drawstrings']],
  ['shorts', ['Shorts_Left_Cord', 'Shorts_Right_Cord']],
  ['sweat-pants', ['Sweat_Pants_Left_Cord', 'Sweat_Pants_Right_Cord']],
  ['lightweight-jacket', ['MQD_Jacket_Cords']]
]);

export function drawstringChoices(id) {
  if (!cords.has(id)) return [];
  return id === 'lightweight-jacket' ? [BLACK] : [WHITE, BLACK];
}

// Validate older design files as well as selections from the editor.
export function drawstringColor(id, value) {
  const choices = drawstringChoices(id);
  return choices.includes(value) ? value : choices[0];
}

export function paintDrawstrings(id, garment, value) {
  if (!garment || !cords.has(id)) return;
  const color = drawstringColor(id, value);
  for (const name of cords.get(id)) {
    garment.getObjectByName(name)?.material.color.set(color);
  }
}

export function renderDrawstrings(id, stateFor, snapshot, getGarment) {
  const choices = drawstringChoices(id);
  let row = document.getElementById('drawstringRow');
  if (row && row.dataset.product !== id) {
    row.remove();
    row = null;
  }
  if (!choices.length) return;

  const state = stateFor();
  state.drawstringColor = drawstringColor(id, state.drawstringColor);
  const fabricRow = document.getElementById('zoneColor')?.closest('.row');
  if (!fabricRow) return;
  if (!row) {
    row = document.createElement('div');
    row.id = 'drawstringRow';
    row.dataset.product = id;
    row.className = 'row';
    row.style.marginTop = '10px';
    if (choices.length === 1) {
      row.textContent = 'Drawstrings · Black';
    } else {
      const label = document.createElement('label');
      label.textContent = 'Drawstrings';
      const select = document.createElement('select');
      select.id = label.htmlFor = 'drawstringColor';
      select.className = 'input';
      select.style.flex = '1';
      select.style.minHeight = '44px';
      for (const color of choices) {
        select.add(new Option(color === BLACK ? 'Black' : 'White', color));
      }
      select.onchange = () => {
        const current = stateFor();
        if (!row.isConnected || current.template || !choices.includes(select.value)) {
          select.value = drawstringColor(id, current.drawstringColor);
          return;
        }
        if (select.value === current.drawstringColor) return;
        snapshot();
        current.drawstringColor = select.value;
        paintDrawstrings(id, getGarment(), select.value);
      };
      row.append(label, select);
    }
    // The sidebar may already have wrapped the fabric controls in a collapsible panel.
    const note = fabricRow.nextElementSibling;
    (note?.matches('.subtle') ? note : fabricRow).after(row);
  }
  const select = row.querySelector('select');
  if (select) {
    select.disabled = !!state.template;
    select.value = state.drawstringColor;
  }
}
