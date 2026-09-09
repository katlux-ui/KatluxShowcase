@showcase @home @taskrecorder @performance
Feature: TaskRecorder Virtualization Showcase (/home/taskrecorder)
  As an enterprise software architect
  I want to review the TaskRecorder reference application architecture
  So that I can verify Katlux's client-side performance under massive data volumes (1,000,000 rows)

  Background:
    Given the user navigates to "/home/taskrecorder"

  Scenario: User inspects the 1-million-row virtualization capability
    Then the heading displays "TaskRecorder Example"
    And the performance section describes handling "1,000,000 (1 million)" rows in real time
    And the page highlights the "cyber-brand" custom visual preset
    And the clone instructions show:
      """
      git clone git@github.com:katlux-ui/TaskRecorder.git
      cd TaskRecorder
      npm install
      npm run dev
      """
