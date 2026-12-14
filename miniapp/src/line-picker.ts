export function createLinePicker<Mood extends string>(lines:Record<Mood,readonly (readonly [string,string])[]>) {
  const recent=new Map<Mood,string[]>();
  return (mood:Mood)=>{
    const last=recent.get(mood)??[];
    const bank=lines[mood];
    const available=bank.filter(([line])=>!last.includes(line));
    const [line,translation]=available[Math.floor(Math.random()*available.length)];
    const history=[...last,line];
    recent.set(mood,history.slice(Math.max(0,history.length-Math.min(10,bank.length-1))));
    return {line,translation};
  };
}
