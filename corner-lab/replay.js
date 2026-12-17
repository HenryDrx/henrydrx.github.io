// One time axis for playback, one road-distance axis for comparing runs.
export const colors = { A: '#75b7ff', B: '#47e4ab', C: '#ff8074' }
export const labels = { A: 'Early', B: 'Balanced', C: 'Late' }
export const keys = Object.keys(labels)
export const clamp = (value, lo, hi) => Math.max(lo, Math.min(value, hi))
export const signed = (v, digits = 3) => (Number(v.toFixed(digits)) > 0 ? '+' : '') + Number(v.toFixed(digits)).toFixed(digits)
export const clock = t => '0:' + t.toFixed(3).padStart(6, '0')

export function sample(rows, value, key = 't') {
  if (value <= rows[0][key]) return rows[0]
  if (value >= rows.at(-1)[key]) return rows.at(-1)
  let lo = 0, hi = rows.length - 1
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1
    if (rows[mid][key] <= value) lo = mid
    else hi = mid
  }
  const a = rows[lo], b = rows[hi]
  const f = (value - a[key]) / (b[key] - a[key])
  const out = {}
  for (const field in a) out[field] = a[field] + f * (b[field] - a[field])
  // Interpolate through neutral when lift-off and first brake pressure
  // occupy adjacent ticks. The simulated driver never presses both pedals.
  const pedal = out.gas - out.brake
  out.gas = Math.max(0, pedal)
  out.brake = Math.max(0, -pedal)
  out.gear = a.gear
  out.cut = a.cut
  // Never blend through a fictitious gear ratio during a shift.
  out.rpm = a.rpm * out.v / a.v
  return out
}

export function prepare(data) {
  for (const run of Object.values(data.runs)) {
    run.frames = run.frames.map(values => Object.fromEntries(data.fields.map((k, i) => [k, values[i]])))
  }
  const reference = data.runs.B.frames
  for (const id of keys) {
    const run = data.runs[id]
    for (const row of run.frames) row.delta = id === 'B' ? 0 : row.t - sample(reference, row.s, 's').t
    run.aligned = data.road.map((_, s) => sample(run.frames, s, 's'))
  }
  data.ranking = keys.filter(k => data.runs[k].stats.valid)
    .sort((a,b) => data.runs[a].stats.time - data.runs[b].stats.time)
  const best = key => [...data.ranking].sort((a,b)=>data.runs[a].stats[key]-data.runs[b].stats[key])[0]
  data.cornerLeader=best('cornerTime')
  data.exitLeader=best('toExit')
  data.straightLeader=best('straightTime')
  const winner=data.ranking[0]
  // Compare arrival times at common road stations. Keep the final change
  // of leader, even if several cars exchange places on the straight.
  if(winner && data.exitLeader!==winner){
    const gap=s=>data.runs[winner].aligned[s].t-Math.min(...data.ranking.slice(1).map(k=>data.runs[k].aligned[s].t))
    for(let s=data.finish;s>data.exit;s--){
      if(gap(s-1)>0 && gap(s)<=0){
        data.pass=s-1+gap(s-1)/(gap(s-1)-gap(s))
        break
      }
    }
  }
  return data
}

export class Replay {
  constructor(data, onFrame) {
    this.data = data
    this.onFrame = onFrame
    this.id = 'A'
    this.t = 0
    this.rate = 1
    this.playing = this.visible = this.compare = false
    this.last = null
    this.tick = now => {
      this.raf = 0
      if (!this.visible) return
      if (this.playing && this.last !== null) this.t += Math.max(0, now-this.last)/1000*this.rate
      this.last = now
      if (this.t >= this.duration) {
        this.t = this.duration
        this.playing = false
      }
      const moving = this.onFrame(this.frame, this)
      if (moving || this.playing) this.request()
    }
  }
  get run() { return this.data.runs[this.id] }
  get duration() { return this.run.stats.time }
  get frame() { return sample(this.run.frames,this.t) }
  request() {
    if (this.visible && !this.raf) this.raf = requestAnimationFrame(this.tick)
  }
  show(visible) {
    this.visible = visible
    this.last = null
    if (visible) this.request()
    else {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
  }
  set(t, playing=this.playing) {
    this.t = clamp(t, 0, this.duration)
    this.playing = playing
    this.last = null
    this.request()
  }
}
