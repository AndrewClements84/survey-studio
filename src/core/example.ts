import type { SurveyTemplate } from './schema';
import { defaultTheme } from './theme';
export const exampleTemplate: SurveyTemplate = {
  schemaVersion:1, id:'a-little-feedback', title:'The little feedback survey',
  welcome:{ title:'Good things start with a conversation.', description:'A few thoughtful questions. A fresh perspective. Help us shape what comes next — it only takes a couple of minutes.', button:'Let’s begin' },
  ending:{ title:'A little feedback. A big difference.', description:'Thank you for sharing your perspective. Good things happen when we listen.', button:'Start again' },
  theme: structuredClone(defaultTheme),
  panels:[
    { id:'hello', title:'First, a little about you.', description:'We’d love to know who’s on the other side of the screen.', questionsPerPage:2, questions:[
      { id:'name', type:'text', title:'What should we call you?', description:'A first name or a nickname is perfect.', required:true, placeholder:'Your lovely name' },
      { id:'role', type:'radio', title:'What brings you here?', description:'Choose the one that feels most like you.', required:true, options:[{ value:'design',label:'I make things look and feel great' },{ value:'development',label:'I build things that work' },{ value:'exploring',label:'A little curiosity brought me here' }] },
    ] },
    { id:'experience', title:'Let’s make it your kind of useful.', description:'A few small details help us see the bigger picture.', questionsPerPage:2, questions:[
      { id:'interests', type:'checkbox', title:'What would you use this for?', description:'Pick as many as you like.', required:true, options:[{value:'feedback',label:'Customer feedback'},{value:'onboarding',label:'A warmer welcome / onboarding'},{value:'research',label:'Thoughtful research'},{value:'other',label:'Something else entirely'}] },
      { id:'other-use', type:'text', title:'We’re curious. What did you have in mind?', description:'This appears when you choose “Something else entirely”.', required:true, visibleWhen:{source:'answer',key:'interests',operator:'contains',value:'other'} },
      { id:'framework', type:'select', title:'Where would you like to embed it?', description:'A developer question, just for the builders.', required:false, visibleWhen:{source:'answer',key:'role',operator:'equals',value:'development'}, options:[{value:'react',label:'React / Next.js'},{value:'vue',label:'Vue / Nuxt'},{value:'html',label:'An ordinary website'},{value:'other',label:'Somewhere else'}] },
      { id:'rating', type:'rating', title:'How does this experience feel so far?', description:'1 is “needs some love”, 5 is “lovely”.', required:true },
    ] },
    { id:'final-thoughts', title:'One last little thought.', description:'The best ideas often start with “what if”.', questionsPerPage:1, questions:[
      { id:'comments', type:'textarea', title:'What would make this indispensable?', description:'Dream a little. We’re all ears.', required:false, placeholder:'I wish it could…' },
      { id:'pro-feedback', type:'text', title:'What should a Pro integration include?', description:'A question revealed by the parent environment’s plan value.', required:false, visibleWhen:{source:'context',key:'plan',operator:'equals',value:'pro'} },
    ] },
  ],
};
