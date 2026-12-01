# P3A saved configuration architecture

The approved mechanism is in-session state plus validated JSON export/import. Configurations contain version, project ID, question IDs, measure, chart type, title, and display limit; they never contain raw responses, credentials, or tokens. Import revalidates project and question access before applying settings. Permanent server-side saved analyses require separate schema and migration approval and remain deferred.
