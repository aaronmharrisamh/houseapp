import {metadata,withDetails} from '../../blueprint/metadata.js';
import {keepDetails} from '../../blueprint/catalogue.js';
import {houseIcon} from './house-icons.js';

export function installDetails(tour,{key,data}) {
  tour.rememberDetails=()=>keepDetails(key,data);
  tour.editDetails=()=>{
    const d=document.createElement('dialog');
    d.className='house-details panel';
    d.setAttribute('aria-labelledby','details-heading');
    d.innerHTML=`<form>
      <header><i>${houseIcon(data.model.levels.length>1?'demo':'house')}</i>
        <h2 id="details-heading">House details</h2></header>
      <label>House title<input name="title" maxlength="120" required></label>
      <label>PuttyPNG label<input name="label" maxlength="48" placeholder="Optional, such as Ideal"></label>
      <label>Address<input name="address" maxlength="160" autocomplete="off"></label>
      <label>Author<input name="author" maxlength="55" autocomplete="off"></label>
      <div><label>House revision<input name="revision" type="number" min="1" step="1" required></label>
      <label>Date<input name="modified" type="date" required></label></div>
      <p>The card includes these details. Leave the address blank to omit it. A new title or revision starts a separate feedback record.</p>
      <output role="alert"></output>
      <footer><button type="button">Cancel</button><button type="submit">Save details</button></footer>
    </form>`;
    const form=d.querySelector('form');
    const values={...metadata({house:data}),revision:data.revision};
    for (const el of form.querySelectorAll('input')) el.value=values[el.name]??'';
    d.querySelector('[type=button]').onclick=()=>d.close();
    d.onkeydown=e=>e.stopPropagation();
    d.onclose=()=>{d.remove();tour.canvas.focus({preventScroll:true});};
    form.onsubmit=e=>{
      e.preventDefault();
      try {
        const updated=withDetails(data,Object.fromEntries(new FormData(form)));
        Object.assign(data,updated);
        tour.house.title=data.name;
        tour.furnishings.find(([id])=>id===key)[1]=data.name;
        const {top,mobile}=tour.ui;
        top.named();
        if(mobile.caption) {
          mobile.caption.textContent=mobile.menu.title=data.name;
          mobile.menu.setAttribute('aria-label','Main menu, '+data.name);
          mobile.fitTitle();
        }
        document.title=data.name+" | Aaron's House Viewer Alpha";
        tour.feedback.house=null;
        tour.blueprintChanged();
        d.close();
        tour.ui.message(tour.rememberDetails()?'House details saved':'Session only. Download the house to keep your edits.');
      } catch(error) {d.querySelector('output').textContent=error.message;}
    };
    document.body.append(d);
    d.showModal();
  };
}
