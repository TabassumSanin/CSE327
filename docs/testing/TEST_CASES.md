# Test Cases (fill Actual and Status only after running `npm test`)

| ID | Scenario | Expected | Actual | Status |
|----|----------|----------|--------|--------|
| M01 | Same category | Match with reasons | | |
| M02 | Category mismatch | No match | | |
| M03 | Ineligible recipient | No match | | |
| M04 | Expired food | No match | | |
| M05 | Too distant | No match | | |
| M06 | Nearer vs farther | Nearer first | | |
| M07 | Urgent vs normal | Urgent first | | |
| M08 | Low quantity | Lower score | | |
| M09 | Equal scores | Ordered by id | | |
| R01 | Good data | Low, not certified safe | | |
| R02 | Expiring soon | Medium | | |
| R03 | Expiring soon and warm | High | | |
| R04 | Expired | Critical | | |
| R05 | Missing data | Human review | | |
| R06 | Thresholds unapproved | Pending approval | | |
