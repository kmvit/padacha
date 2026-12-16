(() => {
  const fmt = n => n.toLocaleString('ru-RU', {maximumFractionDigits:2});
  // Десятичные значения приводим к общей целой шкале до округления.
  function integers(...numbers) {
    const parts = numbers.map(value => {
      const [digits, exp = 0] = String(value).split('e');
      return [BigInt(digits.replace('.', '')), (digits.split('.')[1] || '').length - Number(exp)];
    });
    const decimals = Math.max(0, ...parts.map(([, places]) => places));
    return [10n ** BigInt(decimals), ...parts.map(([n, places]) => n * 10n ** BigInt(decimals - places))];
  }

  function difference(a,b) {
    const [scale, x, y] = integers(a,b);
    return Number(y-x)/Number(scale);
  }

  const calculations = {
    margin: (cost, price) => 'Наценка ' + fmt((price-cost)/cost*100) + ' % · Фудкост ' + fmt(cost/price*100) + ' %',
    point: (fixed, share, bill) => {
      const [scale, costs, percent, average] = integers(fixed,share,bill);
      const numerator = costs * 100n * scale;
      const denominator = (100n * scale - percent) * average;
      const bills = (numerator + denominator - 1n) / denominator;
      const revenue = fixed * 100/(100-share);
      return 'В месяц ' + fmt(revenue) + ' ₽ · Чеков ' + fmt(bills);
    },
    payroll: (hours, rate, bonus) => 'Начислено ' + fmt(hours*rate+bonus) + ' ₽'
  };
  function download(name, rows) {
    const cell = value => {
      if (typeof value === 'number') return String(value).replace('.', ',');
      const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
      return '"' + text.replaceAll('"','""') + '"';
    };
    const csv = rows.map(row => row.map(cell).join(';')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF',csv], {type:'text/csv;charset=utf-8'}));
    link.download = name + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  for (const sheet of document.querySelectorAll('.sheet')) {
    const recipe = sheet.id === 'recipe';
    const list = sheet.querySelector('.lines');
    const save = sheet.querySelector('[data-export]');
    const labels = recipe ? ['Продукт','Ед.','Расход','₽ за ед.','Сумма, ₽']
                          : ['Продукт','Ед.','По учёту','По факту','Разница'];
    function add(values) {
      const row = document.createElement('div');
      row.className = 'ingredient';
      values.forEach((value,i) => {
        const label = document.createElement('label');
        label.textContent = labels[i];
        const input = document.createElement('input');
        if (i > 1) { input.type='number'; input.min='0'; input.step=recipe ? 'any' : '0.000001'; }
        input.value = value;
        label.append(input);
        row.append(label);
      });
      const remove = document.createElement('button');
      remove.textContent = 'Удалить';
      remove.onclick = () => { row.remove(); update(); };
      row.append(document.createElement('span'),remove);
      list.append(row);
      return row;
    }
    function update() {
      const output = sheet.querySelector('output');
      const fields = [...sheet.querySelectorAll('input')];
      const invalid = fields.some(input => !input.value.trim() || !input.validity.valid ||
        (input.type === 'number' && input.valueAsNumber > 1e12));
      const rows = [...sheet.querySelectorAll('.ingredient')];
      if (invalid || (list && !rows.length)) {
        output.textContent = 'Заполните все поля и проверьте значения.';
        if (save) save.disabled = true;
        rows.forEach(row => row.querySelector('span').textContent = '');
        return;
      }
      if (!list) {
        output.textContent = calculations[sheet.id](...fields.map(i => i.valueAsNumber));
        return;
      }
      const data = rows.map(row => {
        const [product,unit,a,b] = [...row.querySelectorAll('input')].map(i => i.type==='number' ? i.valueAsNumber : i.value);
        const value = recipe ? a*b : difference(a,b);
        row.querySelector('span').textContent = labels[4] + ' ' + (recipe ? fmt(value)
          : value.toLocaleString('ru-RU', {maximumFractionDigits: 12}) + ' ' + unit);
        return [product,unit,a,b,recipe ? Number(value.toPrecision(14)) : value];
      });
      const total = data.reduce((sum,row) => sum + row[4],0);
      output.textContent = recipe ? 'Всего ' + fmt(total) + ' ₽ · На порцию ' + fmt(total/fields[1].valueAsNumber) + ' ₽'
        : 'Позиций с расхождением — ' + data.filter(row => row[4] !== 0).length;
      save.disabled = false;
      save.onclick = () => download(sheet.id, [
        ...(recipe ? [[fields[0].value,'Порций',fields[1].valueAsNumber]] : []),
        labels,...data,[output.textContent]
      ]);
    }
    if (list) {
      add(recipe ? ['Лапша','кг',0.3,400] : ['Яйца','шт.',60,57]);
      if (recipe) {
        add(['Бульон','л',0.7,200]);
        add(['Яйцо','шт.',2,15]);
      } else {
        sheet.querySelector('[data-blank]').onclick = () => download('inventory',[labels,...Array(20).fill(['','','','',''])]);
      }
      sheet.querySelector('[data-add]').onclick = () => {
        add(['','кг',0,0]).querySelector('input').focus();
        update();
      };
    }
    sheet.addEventListener('input',update);
    update();
  }
})();
