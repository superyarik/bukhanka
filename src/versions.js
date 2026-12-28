/** Camera and body permissions shared by the viewer, preview capture and offline builds. */
export const versions={
    stock:{code:'УАЗ-220695',name:'Пассажирская',detail:'9 мест',swatch:'#819e8e'},
    orange:{code:'УАЗ-390995',name:'Экспедиция',detail:'Оранжевый · 7 мест',swatch:'#ec611f'},
    green:{code:'УАЗ-390995',name:'Экспедиция',detail:'Защитный · 7 мест',swatch:'#626e43'},
    raptor:{code:'УАЗ-390995',name:'Юбилейная · 65 лет',detail:'Зелёный Раптор · 7 мест',swatch:'#19c448'},
    mint:{code:'УАЗ-220695',name:'Mint · 60 лет',detail:'Мятно-белый · 9 мест',swatch:'#94bba8'}
};
export const isCombi=variant=>versions[variant]?.code==='УАЗ-390995';
export function permitsView(key,variant){
    if(key==='badge')return variant==='raptor';
    if(key==='mintBadge')return variant==='mint';
    if(key==='ledge')return variant!=='stock';
    if(['basket','protection','winch','carrier','stitch','partition','cargo'].includes(key))return isCombi(variant);
    return true;
}
