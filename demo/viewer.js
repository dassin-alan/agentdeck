(() => {
  const byId = id => document.getElementById(id);
  const fields = [...document.querySelectorAll("[data-zh]")].map(el => [el, el.textContent]);
  let zh = false;
  let acknowledged = false;
  let interrupted = false;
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
    byId("ack").disabled = interrupted;
    byId("interrupt").disabled = acknowledged;
    byId("interrupt").textContent = interrupted ? choose("Check delivery", "核对送达状态") : choose("Simulate disconnect", "模拟断线");
    byId("recovery").textContent = acknowledged
      ? choose("Undo acceptance to try a disconnect.", "撤销签收后可模拟断线。")
      : choose("Hide the last receipt, then check the recorded delivery. No task runs again.",
        "模拟丢失最后一份回执，再从记录中找回。任务不会重复执行。");
    if (interrupted) {
      byId("pending").textContent = choose("Unverified", "待核对");
      byId("explain").textContent = choose("Connection lost. Check delivery before accepting.", "连接中断。请先核对送达记录，再签收。");
      byId("recovery").textContent = choose("The task finished. Its receipt is temporarily unavailable.", "任务已结束，回执暂时不可见。");
    }
    document.querySelectorAll(".bar").forEach((el, i) => {
      el.style.left = (100 * tasks[i].offset / 130) + "%";
      el.style.width = (100 * tasks[i].duration / 130) + "%";
    });
  }
  byId("delay").addEventListener("input", update);
  byId("ack").onclick = () => { acknowledged = !acknowledged; update(); };
  byId("interrupt").onclick = () => { interrupted = !interrupted; update(); };
  byId("reset").onclick = () => { interrupted = false; byId("delay").value = "10"; acknowledged = false; update(); };
  byId("lang").onclick = () => {
    zh = !zh;
    document.documentElement.lang = zh ? "zh-CN" : "en";
    byId("lang").lang = zh ? "en" : "zh-CN";
    byId("lang").textContent = zh ? "English" : "中文";
    fields.forEach(([el, en]) => { el.textContent = choose(en, el.dataset.zh); });
    update();
  };
  if (location.hash === "#zh") byId("lang").click();
  else update();
})();
