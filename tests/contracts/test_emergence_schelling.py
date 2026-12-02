import json
from pathlib import Path

from jsonschema import Draft202012Validator

from test_education_api import call
from test_flagship_projection import launch


def test_schelling_trace_uses_actual_move_and_bounded_run_evidence(local_app):
    key = launch(local_app, "schelling_segregation")
    stored = call(local_app, f"/api/runs/{key}/export")
    result = stored["result"]
    event = next(event for event in result["events"] if event["event_type"] == "move")
    seq = event["seq"]
    endpoint = f"/api/emergence/runs/{key}/trace"
    assert call(local_app, endpoint + f"?seq={seq}&as_of_seq={seq - 1}",
                status=422)["detail"] == "FOCUS_NOT_VISIBLE"
    trace = call(local_app, endpoint + f"?seq={seq}&as_of_seq={seq}")
    schema_file = Path(__file__).resolve().parents[2] / "schemas/emergence_trace.schema.json"
    Draft202012Validator(json.loads(schema_file.read_text())).validate(trace)
    assert trace["focus"] == {"event_seq": seq, "clock": "round", "economic_time": event["round"],
                               "metric_id": "similarity"}
    assert trace["evidence_level"] == "exact_identity"
    assert trace["as_of_seq"] == seq and trace["result_hash"] == stored["result_hash"]
    assert {node["actor_id"] for node in trace["nodes"] if node["kind"] == "relation"} == {
        neighbor["actor"] for neighbor in event["changed_neighbors"]
    }
    metrics = [node for node in trace["nodes"] if node["kind"] == "system_metric"]
    assert [(node["metric_id"], node["source_refs"][0]["seq"], node["value"]) for node in metrics] == [
        (metric, tick, result["snapshots"][tick]["metrics"][metric])
        for tick in (seq - 1, seq) for metric in ("similarity", "satisfied")
    ]
    for item in trace["nodes"] + trace["edges"]:
        for ref in item["source_refs"]:
            assert (ref["run_id"], ref["result_hash"]) == (key, stored["result_hash"])
            assert ref["seq"] <= seq and ref["event_type"] == result["events"][ref["seq"]]["event_type"]
    opening = call(local_app, endpoint + "?seq=0&as_of_seq=0")
    assert opening["evidence_level"] == "partial"
    assert all(edge["kind"] != "model_rule" for edge in opening["edges"])
    assert call(local_app, endpoint + f"?seq={seq}&as_of_seq=9999",
                status=404)["detail"] == "SNAPSHOT_NOT_AVAILABLE"


def test_role_lens_shares_run_focus_without_showing_the_city_or_other_decisions(local_app):
    key = launch(local_app, "schelling_segregation", action="stay")
    route = f"/api/emergence/runs/{key}/trace"
    args = "seq=2&as_of_seq=2"
    system = call(local_app, f"{route}?{args}")
    role = call(local_app, f"{route}?{args}&perspective=role")
    assert role["perspective"] == "role"
    assert role["run_id"] == system["run_id"] and role["focus"]["event_seq"] == system["focus"]["event_seq"]
    assert role["evidence_level"] == "partial" and not role["edges"]
    assert {node["actor_id"] for node in role["nodes"]} == {"A001"}
    assert {node["kind"] for node in role["nodes"]} == {"actor_state"}
    assert "邻居" in role["nodes"][0]["label"]
    assert all(ref["actor"] in (None, "A001") for node in role["nodes"] for ref in node["source_refs"])
    assert call(local_app, f"{route}?{args}&perspective=role&actor_id=B014",
                status=422)["detail"] == "ACTOR_NOT_VISIBLE"


def test_overlap_is_visible_without_rewriting_the_original_run(local_app):
    from services.simulation.auction import digest

    key = launch(local_app, "schelling_segregation", action="move")
    run = call(local_app, f"/api/runs/{key}/export")
    archived_hash = "04d946af540d836d62224067ab19688ce4791630faf58b85df51f44e4a29a2f7"
    assert digest(run["result"]) == run["result_hash"] == archived_hash
    view = call(local_app, f"/api/runs/{key}/classroom-view?tick=65")
    trace = call(local_app, f"/api/emergence/runs/{key}/trace?seq=65&as_of_seq=65")
    assert view["result_hash"] == trace["result_hash"] == archived_hash
    original, projected = run["result"]["events"][65], view["events"][65]
    assert projected["changed_neighbors"] == original["changed_neighbors"]
    assert len(original["changed_neighbors"]) == 11 and projected["actor_id"] == "B083"
    assert "共有 11 户，其中 9 户的邻居成员改变" in projected["summary"]
    assert next(node["label"] for node in trace["nodes"] if node["kind"] == "event") == projected["summary"]
    unchanged = {node["actor_id"] for node in trace["nodes"] if "邻居成员保持不变" in node["label"]}
    assert unchanged == {"A095", "A104"}

    def neighbor_ids(frame, actor):
        grid = frame["grid"]
        cells, size = grid["cells"], grid["size"]
        pos = cells.index(actor)
        return {value for i, value in enumerate(cells) if value and value != actor
                and abs(i // size - pos // size) <= 1 and abs(i % size - pos % size) <= 1}

    assert unchanged == {
        row["actor"] for row in projected["changed_neighbors"]
        if neighbor_ids(view["previous"], row["actor"]) == neighbor_ids(view["frame"], row["actor"])
    }
