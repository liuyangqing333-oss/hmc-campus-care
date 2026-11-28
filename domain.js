(function (root) {
  'use strict';
  const NOW = '2026-12-01T09:30:00+08:00';
  const TIMES = ['12:20', '12:50', '18:00', '18:30', '19:00'];
  const STATUS = { booked:'待到场', arrived:'已到场', serving:'服务中', completed:'已完成', cancelled:'已取消', absent:'未到场' };
  const therapists = [
    {id:'t1',name:'沈清禾',title:'康复治疗师',initial:'沈',color:'sage',tags:['运动康复','肌骨康复'],bio:'关注日常活动与运动后的功能恢复，以耐心的沟通，陪伴每一次进步。',score:'4.9',reviews:28},
    {id:'t2',name:'陈予安',title:'康复治疗师',initial:'陈',color:'sand',tags:['物理治疗','功能训练'],bio:'从细致的功能评估出发，为师生提供适合的康复服务与活动指导。',score:'4.9',reviews:24},
    {id:'t3',name:'许知远',title:'康复治疗师',initial:'许',color:'blue',tags:['运动损伤','姿势指导'],bio:'注重运动习惯与身体功能，帮助师生建立更舒适的校园生活节奏。',score:'4.8',reviews:19}
  ];
  function stamp(date,time) { return new Date(date+'T'+time+':00+08:00').getTime(); }
  function week(date) { const d = new Date(date+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)); return d.toISOString().slice(0,10); }
  function session(time) { return time < '15:00' ? 'noon':'evening'; }
  function end(time) { const [h,m]=time.split(':').map(Number); const n=h*60+m+30; return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`; }
  function live(b) { return ['booked','arrived','serving','completed','absent'].includes(b.status); }
  function notify(s,title,body,kind='booking') { s.messages.unshift({id:'m'+s.sequence++,title,body,kind,read:false,time:'刚刚'}); }
  function upgrade(s) {
    s.profiles ||= {};
    for(const role of ['student','teacher','therapist','admin']) {
      s.profiles[role] ||= {};
      if(typeof s.profiles[role].department!=='string') s.profiles[role].department='';
    }
    for(const b of s.bookings) if(typeof b.department!=='string') b.department='';
    return s;
  }
  function updateDepartment(s,role,value) {
    if(!['student','teacher','therapist','admin'].includes(role)) return {ok:false,error:'无效角色'};
    const department=typeof value==='string'?value.trim():'';
    if(!department) return {ok:false,error:'请填写所在学院或部门'};
    if(department.length>50) return {ok:false,error:'学院/部门名称最多50个字'};
    upgrade(s); s.profiles[role].department=department;
    return {ok:true};
  }
  function seed() {
    const shifts = {};
    for(const day of [2,7,9,14,16,21,23,28,30]) {
      const date = '2026-12-'+String(day).padStart(2,'0');
      for(const part of ['noon','evening']) shifts[date+'-'+part]={status:day===16?'paused':day===21?'pending':'open', staff:['t1','t2','t3'], applications:day===21?['t1','t2']:[], exits:[], reason:day===16?'场地维护，暂停服务':''};
    }
    return upgrade({version:1,sequence:100,shifts,resources:[
      {id:'bed1',name:'01号床位',kind:'bed',status:'active'}, {id:'bed2',name:'02号床位',kind:'bed',status:'active'},
      {id:'if1',name:'中频电 · 通道1',kind:'device',status:'active'}, {id:'if2',name:'中频电 · 通道2',kind:'device',status:'active'},
      {id:'us1',name:'超声波治疗仪',kind:'device',status:'active'}, {id:'ir1',name:'红外线 · 设备1',kind:'device',status:'active'}, {id:'ir2',name:'红外线 · 设备2',kind:'device',status:'maintenance'}
    ],bookings:[
      {id:'HY20261207001',userId:'student',name:'林知夏',identity:'student',date:'2026-12-07',time:'18:30',therapist:'t1',bed:'bed1',status:'booked'},
      {id:'HY20261125002',userId:'student',name:'林知夏',identity:'student',date:'2026-11-25',time:'18:00',therapist:'t2',bed:'bed1',status:'completed'},
      {id:'HY20261202003',userId:'demo-patient',name:'周予宁',identity:'student',date:'2026-12-02',time:'18:30',therapist:'t1',bed:'bed1',status:'booked'},
      {id:'HY20261202004',userId:'demo-teacher',name:'苏文老师',identity:'teacher',date:'2026-12-02',time:'12:20',therapist:'t1',bed:'bed1',status:'booked'}
    ],messages:[
      {id:'m1',title:'12月预约已开放',body:'本月已确认场次现已开放预约。每周一、周三，让健康关怀与你相伴。',kind:'notice',read:false,time:'今天 09:00'},
      {id:'m2',title:'你的预约已确认',body:'12月7日 18:30，沈清禾治疗师将在校园理疗服务中心等候你。',kind:'booking',read:false,time:'今天 09:12'},
      {id:'m3',title:'服务体验如何？',body:'11月25日的服务已完成，欢迎在7日内留下你的评价。',kind:'review',read:true,time:'11月25日 18:40'}
    ],feedback:[],logs:[]});
  }
  function availability(s,r,now=NOW) {
    const shift=s.shifts[r.date+'-'+session(r.time)];
    if(r.identity==='student' && session(r.time)==='noon') return {error:'学生仅可预约晚间场次'};
    if(!TIMES.includes(r.time)||!shift||shift.status!=='open') return {error:shift?.status==='paused'?'该场次已停诊': '该场次尚未开放预约'};
    if(stamp(r.date,r.time)-new Date(now).getTime()<2*3600000) return {error:'已过预约截止时间（开始前2小时）'};
    const quota = session(r.time)==='noon'?4:r.identity==='teacher'?2:4;
    const used=s.bookings.filter(b=>live(b)&&b.date===r.date&&session(b.time)===session(r.time)&&b.identity===r.identity).length;
    if(used>=quota) return {error:(r.identity==='teacher'?'教师':'学生')+'名额已满'};
    const occupied=s.bookings.filter(b=>live(b)&&b.date===r.date&&b.time===r.time);
    const beds=s.resources.filter(b=>b.kind==='bed'&&b.status==='active'&&!occupied.some(o=>o.bed===b.id));
    if(!beds.length) return {error:'该时段床位已满'};
    const staff=shift.staff.filter(t=>!occupied.some(o=>o.therapist===t));
    if(!staff.length) return {error:'该时段治疗师已约满'};
    if(r.therapist&&!staff.includes(r.therapist)) return {error:'该治疗师在此时段不可预约'};
    return {ok:true,remaining:Math.min(beds.length,staff.length,quota-used),beds,staff,quotaRemaining:quota-used};
  }
  function book(s,r,now=NOW) {
    const a=availability(s,r,now); if(!a.ok) return {ok:false,...a};
    if(!['student','teacher'].includes(r.identity)||!r.userId||!r.name) return {error:'请先完成校园身份审核',ok:false};
    if(!r.therapist||!a.staff.includes(r.therapist)) return {error:'请选择治疗师',ok:false};
    const owned=s.bookings.filter(b=>b.userId===r.userId&&live(b));
    if(owned.some(b=>week(b.date)===week(r.date))) return {error:'每周最多预约1次，本周已有服务记录',ok:false};
    if(owned.filter(b=>['booked','arrived','serving'].includes(b.status)&&stamp(b.date,b.time)>new Date(now).getTime()).length>=2) return {error:'未来未完成预约最多2次，请先完成已有预约',ok:false};
    const booking={...r,department:typeof r.department==='string'?r.department.trim().slice(0,50):'',id:'HY'+r.date.replaceAll('-','')+String(s.sequence++).padStart(3,'0'),bed:a.beds[0].id,status:'booked'};
    s.bookings.push(booking);
    notify(s,'预约成功',`${r.date.slice(5).replace('-','月')}日 ${r.time}，已为你预留服务时段、床位与治疗师。`);
    return {ok:true,booking};
  }
  function cancel(s,id,now=NOW) {
    const b=s.bookings.find(b=>b.id===id);
    if(!b||b.status!=='booked') return {ok:false,error:'当前预约状态不可取消'};
    if(stamp(b.date,b.time)-new Date(now).getTime()<4*3600000) return {ok:false,error:'距服务开始不足4小时，请联系管理员'};
    b.status='cancelled'; b.cancelReason='用户主动取消';
    notify(s,'预约已取消',`${b.date.slice(5)} ${b.time} 的预约已取消，名额已释放。`);
    return {ok:true};
  }
  function advance(s,id,next,device) {
    const b=s.bookings.find(b=>b.id===id);
    const flow={booked:'arrived',arrived:'serving',serving:'completed'};
    if(!b||flow[b.status]!==next) return {ok:false,error:'请按到场、开始服务、完成服务的顺序操作'};
    if(next==='serving'&&device&&device!=='none') {
      if(!s.resources.some(r=>r.id===device&&r.kind==='device'&&r.status==='active')) return {ok:false,error:'设备处于维护状态，暂不可用'};
      if(s.bookings.some(o=>o.id!==id&&o.device===device&&o.status==='serving')) return {ok:false,error:'该设备通道正在占用，请选择其他通道'};
      b.device=device;
    }
    b.status=next;
    if(next==='completed') { b.finishedAt=NOW; notify(s,'服务已完成','感谢你的信任，欢迎在7日内评价本次服务。','review'); }
    return {ok:true};
  }
  const api={NOW,TIMES,STATUS,therapists,seed,upgrade,updateDepartment,stamp,week,session,end,live,availability,book,cancel,advance,notify};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  root.Campus=api;
})(typeof globalThis!=='undefined'?globalThis:this);
