import { useState } from 'react';
import { parseTemplate } from '@andrewclements84/survey-studio';
import { SurveyPlayer } from '@andrewclements84/survey-studio/react';
import { SurveyEditor } from '@andrewclements84/survey-studio/editor';
import '@andrewclements84/survey-studio/styles.css';
import json from './feedback.json';

export function MySurvey() {
  return <SurveyPlayer template={parseTemplate(json)} context={{plan:'pro'}} onComplete={async submission => {
    const response = await fetch('/api/responses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(submission)});
    if (!response.ok) throw new Error('Could not save your response. Please try again.');
  }}/>;
}
export function MyEditor() {
  const [template,setTemplate] = useState(() => parseTemplate(json));
  return <SurveyEditor value={template} onChange={setTemplate} context={{plan:'free'}}/>;
}
