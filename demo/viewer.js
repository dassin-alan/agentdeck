(() => {
  const byId = id => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-zh]")].map(el => [el, el.textContent]);
  let zh = false;
  let acknowledged = false;
  const choose = (en, cn) => zh ? cn : en;
  function update() {
    const delay = Number(byId("delay").value);
    const { tasks, timeline } = replay(delay, acknowledged);
    const m = timeline.metrics;
    byId("seconds").textContent = delay + "s";
    byId("coverage").textContent = m.subagentCoverageMs / 1000;
    byId("sum").textContent = m.subagentSumMs / 1000;
    byId("overlap").textContent = m.subagentOverlapMs / 1000;
    byId("receipt").textContent = m.subagentAcked + " / " + m.subagentFinished;
    const waiting = m.subagentAckPending > 0;
    byId("pending").classList.toggle("waiting", waiting);
    byId("pending").textContent = waiting ? choose("Delivered", "已送达") : choose("Accepted", "已签收");
    byId("ack").textContent = waiting ? choose("Accept report", "签收报告") : choose("Undo acceptance", "撤销签收");
    byId("explain").textContent = waiting
      ? choose("The report arrived. The parent run hasn’t accepted it yet.", "报告已经送达，主任务还没有签收。")
      : choose("All three results accepted. Receipt status doesn’t change execution time.", "三份结果都已签收。签收状态不会改变执行用时。");
    document.querySelectorAll(".bar").forEach((el, i) => {
      el.style.left = (100 * tasks[i].offset / 130) + "%";
      el.style.width = (100 * tasks[i].duration / 130) + "%";
    });
  }
  byId("delay").addEventListener("input", update);
  byId("ack").onclick = () => { acknowledged = !acknowledged; update(); };
  byId("reset").onclick = () => { byId("delay").value = "10"; acknowledged = false; update(); };
  byId("lang").onclick = () => {
    zh = !zh;
    document.documentElement.lang = zh ? "zh-CN" : "en";
    byId("lang").lang = zh ? "en" : "zh-CN";
    byId("lang").textContent = zh ? "English" : "中文";
    fields.forEach(([el, en]) => { el.textContent = choose(en, el.dataset.zh); });
    update();
  };
  update();
})();
