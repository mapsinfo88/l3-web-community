import { describe, expect, it } from "vitest";
import {
  addVertex,
  finishSession,
  pickSubject,
  readoutOf,
  sessionFeatures,
  startSession,
  subjectOf,
  waitingFor,
  type MeasureSubject
} from "../measureSession";
const PIPE_A: MeasureSubject = {
  id: "1",
  kind: "管段",
  label: "管段 1",
  line: [
    [116.19, 39.91],
    [116.191, 39.911]
  ],
  elevations: [50, 50.2],
  covers: [1.2, 1.4],
  diameterMm: 300
};
const PIPE_B: MeasureSubject = {
  id: "2",
  kind: "管段",
  label: "管段 2",
  line: [
    [116.192, 39.9105],
    [116.193, 39.9115]
  ],
  elevations: [50.1, 50.3],
  covers: [1.1, 1.3],
  diameterMm: 200
};
describe("会话推进", () => {
  it("逐点累加顶点，60 个点封顶（点疯了也不能让浏览器跟着疯）", () => {
    let session = startSession("distance");
    for (let i = 0; i < 70; i += 1) {
      session = addVertex(session, [116 + i * 0.0001, 39.9]);
    }
    expect(session.vertices).toHaveLength(60);
  });
  it("双击结束：距离要 2 点、面积要 3 点，不够就不结束", () => {
    const one = addVertex(startSession("distance"), [116.19, 39.9]);
    expect(finishSession(one).finished).toBe(false);
    const two = addVertex(one, [116.191, 39.901]);
    expect(finishSession(two).finished).toBe(true);
    const twoForArea = addVertex(
      addVertex(startSession("area"), [116.19, 39.9]),
      [116.191, 39.901]
    );
    expect(finishSession(twoForArea).finished).toBe(false);
  });
  it("垂直净距：选满两根出结果，第三根点下去就是换一对", () => {
    let session = startSession("clearance");
    session = pickSubject(session, PIPE_A);
    expect(session.subjects).toHaveLength(1);
    session = pickSubject(session, PIPE_B);
    expect(session.subjects).toHaveLength(2);
    session = pickSubject(session, PIPE_A);
    expect(session.subjects).toHaveLength(1);
    expect(session.subjects[0].id).toBe("1");
  });
  it("埋深只要一个对象，选中即出结果", () => {
    const session = pickSubject(startSession("depth"), PIPE_A);
    expect(session.subjects).toHaveLength(1);
    expect(session.finished).toBe(true);
  });
  it("提示语说清还缺什么，不让人对着图猜", () => {
    expect(waitingFor(startSession("distance"))).toContain("第 1 个点");
    expect(waitingFor(startSession("clearance"))).toBe("点第 1 根管子");
    expect(waitingFor(startSession("depth"))).toContain("点一根管子");
  });
});
describe("读数", () => {
  it("距离：两点之间按大球面距离给长度", () => {
    let session = startSession("distance");
    session = addVertex(session, [116.19, 39.9]);
    session = addVertex(session, [116.2, 39.9]);
    session = finishSession(session);
    const readout = readoutOf(session);
    expect(readout?.lines[1].label).toBe("折线长");
    expect(readout?.lines[1].value).toMatch(/^8[0-9]{2}\.\d m$/);
  });
  it("面积：三个点围出面积，围不够就说『至少 3 个点』", () => {
    let session = startSession("area");
    session = addVertex(session, [116.19, 39.9]);
    session = addVertex(session, [116.191, 39.9]);
    const open = readoutOf(session);
    expect(open?.lines[1].value).toBe("至少 3 个点");
    session = addVertex(session, [116.19, 39.901]);
    const closed = readoutOf(session);
    expect(closed?.lines[1].value).toMatch(/㎡/);
  });
  it("埋深：库里存 0 一律读成『未采集』，不报『埋深 0 米』", () => {
    const session = pickSubject(startSession("depth"), {
      ...PIPE_A,
      covers: [0, 0]
    });
    const readout = readoutOf(session);
    expect(readout?.lines[0].value).toBe("未采集");
    expect(readout?.lines.some(item => item.value.includes("0.00 m"))).toBe(
      false
    );
  });
  it("埋深过浅要报警，限值仍是老 config 那条 0.7 m", () => {
    const session = pickSubject(startSession("depth"), {
      ...PIPE_A,
      covers: [0.5, 1.2]
    });
    const readout = readoutOf(session);
    expect(readout?.lines[0].level).toBe("warn");
  });
  it("垂直净距：两管都选中才给数，窗口外不判", () => {
    const near = pickSubject(pickSubject(startSession("clearance"), PIPE_A), {
      ...PIPE_B,
      line: [
        [116.1902, 39.9101],
        [116.1912, 39.9111]
      ]
    });
    const readout = readoutOf(near);
    expect(readout?.lines[0].label).toBe("最小水平净距");
    expect(readout?.lines[1].label).toBe("垂直净距");
    const far = pickSubject(pickSubject(startSession("clearance"), PIPE_A), {
      ...PIPE_B,
      line: [
        [116.3, 39.95],
        [116.31, 39.96]
      ]
    });
    const farReadout = readoutOf(far);
    expect(farReadout?.lines[1].value).toContain("窗口外不判");
  });
  it("只选一根管子时不出数，只说要选第二根", () => {
    const readout = readoutOf(pickSubject(startSession("clearance"), PIPE_A));
    expect(readout?.lines[0].value).toBe("管段 1");
    expect(readout?.pending).toContain("再点第 2 根");
  });
});
describe("绘图要素", () => {
  it("顶点与折线进 scratch source，subject 单独着色", () => {
    let session = startSession("distance");
    session = addVertex(session, [116.19, 39.9]);
    session = addVertex(session, [116.2, 39.9]);
    const roles = (
      sessionFeatures(session) as {
        properties: {
          role: string;
        };
        geometry: {
          type: string;
        };
      }[]
    ).map(feature => feature.properties.role);
    expect(roles.filter(role => role === "vertex")).toHaveLength(2);
    expect(roles).toContain("path");
    const picked = pickSubject(startSession("clearance"), PIPE_A);
    const pickedRoles = (
      sessionFeatures(picked) as {
        properties: {
          role: string;
        };
      }[]
    ).map(feature => feature.properties.role);
    expect(pickedRoles).toContain("subject");
  });
  it("没有会话时没有要素", () => {
    expect(sessionFeatures(null)).toEqual([]);
  });
});
describe("选中要素转量测对象", () => {
  it("管段：几何与两端原值都带上，管径文本也认", () => {
    const subject = subjectOf({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [116.19, 39.9],
          [116.191, 39.901]
        ]
      },
      properties: {
        OBJECTID: 42,
        D_S: "DN200",
        S_DEEP: 1.1,
        E_DEEP: 0,
        S_H: 50,
        E_H: 50.2
      }
    } as never);
    expect(subject.kind).toBe("管段");
    expect(subject.diameterMm).toBe(200);
    expect(subject.line).toHaveLength(2);
    expect(subject.covers).toEqual([1.1, 0]);
  });
  it("管点：没有两端，只有埋深", () => {
    const subject = subjectOf({
      type: "Feature",
      geometry: { type: "Point", coordinates: [116.19, 39.9] },
      properties: {
        OBJECTID: 7,
        PNO: "FM-0001",
        DEEP: 1.6,
        SPEC: "DN300"
      }
    } as never);
    expect(subject.kind).toBe("管点");
    expect(subject.label).toContain("FM-0001");
    expect(subject.line).toHaveLength(1);
    expect(subject.covers[0]).toBe(1.6);
  });
});
