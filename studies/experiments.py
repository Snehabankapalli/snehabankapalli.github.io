"""Run with python3 experiments.py. All fixtures are synthetic and times are integers."""
import unittest


def shift_counts(events, end):
    # (event ID, production minute, arrival minute), one completion per ID
    return (sum(arrival < end for _, _, arrival in events),
            len({key for key, event, _ in events if event < end}))


def overdue(assignments, completions, today, by_assignment=True):
    # Both tables start with (assignment, worker, course).
    def key(row):
        return row[0] if by_assignment else row[1:3]

    done = {key(row) for row in completions if row[3] <= today}
    return [row[0] for row in assignments if row[3] < today and key(row) not in done]


def misses(predictions, scenes):
    return sum(predictions[key] == "miss" for key in scenes)


def differences(source, target):
    return sorted(k for k in source.keys() | target.keys()
                  if k not in source or k not in target or source[k] != target[k])


def features(records, cutoff, check_arrival=True):
    # (maintenance time, time available to the pipeline)
    return sum(event < cutoff and (available < cutoff or not check_arrival)
               for event, available in records)


class Experiments(unittest.TestCase):
    def test_robotics(self):
        events = [("a", 1, 1), ("b", 2, 3), ("a", 1, 4), ("a", 1, 5), ("c", 8, 12)]
        result = shift_counts(events, 10)
        self.assertEqual(result, (4, 3))
        self.assertEqual(shift_counts(events * 2, 10)[1], 3)
        print("Robotics | arrival rows, distinct event-time units", result)

    def test_safety(self):
        assigned = [(1, "A", "lift", 2), (2, "A", "lift", 8), (3, "B", "lift", 9)]
        done = [(1, "A", "lift", 1)]
        result = [overdue(assigned, done, 10, mode) for mode in (False, True)]
        self.assertEqual(result, [[3], [2, 3]])
        self.assertEqual(overdue(assigned, done * 2, 8), [])
        print("Safety | overdue IDs by worker-course vs assignment", result)

    def test_fleet(self):
        baseline = {"day": "hit", "rain": "miss", "night": "miss"}
        candidate = {"day": "hit", "rain": "miss"}
        paired = baseline.keys() & candidate.keys()
        result = (misses(baseline, baseline), misses(candidate, candidate),
                  misses(baseline, paired), misses(candidate, paired))
        self.assertEqual(result, (2, 1, 1, 1))
        self.assertEqual(baseline.keys() - paired, {"night"})
        print("Fleet | raw then paired misses (baseline, candidate)", result)

    def test_healthcare(self):
        source = {"a": 100, "b": 200, "c": 50}  # cents
        target = {"a": 200, "b": 100, "c": 50}
        self.assertEqual((len(source), sum(source.values())), (len(target), sum(target.values())))
        delta = differences(source, target)
        self.assertEqual(delta, ["a", "b"])
        for _ in range(2):
            target.update({key: source[key] for key in delta})
            self.assertEqual(differences(source, target), [])
        self.assertEqual(differences(source, {"a": 100, "b": 200, "d": 50}), ["c", "d"])
        print("Healthcare | differing keys before and after replay", delta, differences(source, target))

    def test_operations(self):
        records = [(1, 2), (4, 5), (6, 12), (11, 13)]
        result = [features(records, 10, mode) for mode in (False, True)]
        self.assertEqual(result, [3, 2])
        self.assertEqual(features([(9, 10)], 10), 0)
        print("Operations | event-only vs available maintenance counts", result)


if __name__ == "__main__":
    unittest.main()
