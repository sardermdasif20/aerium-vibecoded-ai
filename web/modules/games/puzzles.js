import {matchingTiles} from './world.js';
import {el,button,row,lead,live,tabs} from './ui.js';
const puzzle='530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const answer='534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const label=['Reed','Shell','Leaf','Pearl','Moon','Star'];
export function puzzles(app,g){
  let abort=null,tag=0;app.append(lead('Puzzle World','Quiet games for one or two players.'));
  function section(fn){return p=>{abort?.abort();abort=new AbortController();const gen=++tag;Promise.resolve(fn(p,gen)).catch(e=>{if(!abort.signal.aborted&&tag===gen)p.textContent=e.message;});};}
  tabs(app,{
    Pairs:section(async(p,gen)=>{
      let s=g.state().pairs||{cards:matchingTiles(),matched:[],turns:0},open=[],busy=false;
      const board=el('div',{class:'wl-gameboard wl-cards'}),msg=live('Turn over two cards to find a pair.');
      p.append(msg,board,button('New deal',async()=>{if(busy)return;busy=true;s={cards:matchingTiles(),matched:[],turns:0};open=[];await save();busy=false;render();}));
      const save=()=>g.change(a=>a.pairs=s);
      function render(){board.replaceChildren();s.cards.forEach((v,i)=>{const shown=open.includes(i)||s.matched.includes(i);board.append(button(shown?label[v]:'◇',()=>pick(i),shown?'':'wl-cardback',{'aria-label':'Card '+(i+1)+(shown?', '+label[v]:', face down'),disabled:s.matched.includes(i)||open.includes(i)}));});}
      async function pick(i){if(busy||open.includes(i)||s.matched.includes(i))return;open.push(i);render();if(open.length<2)return;busy=true;s.turns++;
        if(s.cards[open[0]]===s.cards[open[1]]){s.matched.push(...open);g.cue('leaf');msg.textContent=s.matched.length===12?'All pairs found in '+s.turns+' turns.':'Matched '+label[s.cards[i]]+'.';}
        else {msg.textContent='Different cards. Try another pair.';await new Promise(r=>setTimeout(r,700));}
        open=[];await save();busy=false;if(gen===tag)render();}
      render();
    }),
    Sudoku:section(p=>{
      let saved=g.state().sudoku||{offset:0,entries:{}};
      const remap=(d)=>d==='0'?'':String((Number(d)-1+saved.offset)%9+1);
      const board=el('div',{class:'wl-gameboard wl-sudoku'}),msg=live('Fill each row, column and box with the digits 1–9.');
      const save=()=>g.change(a=>a.sudoku=saved);
      function draw(){board.replaceChildren();for(let i=0;i<81;i++){const fixed=puzzle[i]!=='0',field=el('input',{readOnly:fixed,value:fixed?remap(puzzle[i]):saved.entries[i]||'',maxLength:1,inputMode:'numeric','aria-label':'Row '+(Math.floor(i/9)+1)+' column '+(i%9+1)});
        if([2,5].includes(Math.floor(i/9)))field.style.borderBottom='2px solid #5f7968';
        field.oninput=async()=>{const v=field.value.replace(/[^1-9]/g,'').slice(-1);field.value=v;saved.entries[i]=v;await save();};board.append(field);}}
      function check(){let missing=0,errors=0;for(let i=0;i<81;i++)if(puzzle[i]==='0'){if(!saved.entries[i])missing++;else if(saved.entries[i]!==remap(answer[i]))errors++;}
        msg.textContent=errors?errors+' entries need a second look.':missing?missing+' empty cells. All filled entries agree with the solution.':'Sudoku solved!';if(!missing&&!errors)g.cue('reward');}
      p.append(msg,board,row(button('Check entries',check,'wl-main'),button('Reveal one cell',async()=>{const i=[...puzzle].findIndex((d,i)=>d==='0'&&saved.entries[i]!==remap(answer[i]));if(i>=0){saved.entries[i]=remap(answer[i]);await save();draw();check();}}),button('New puzzle',async()=>{saved={offset:(saved.offset+1)%9,entries:{}};await save();draw();msg.textContent='New number arrangement ready.';})));
      draw();
    }),
    Chess:section(async(p,gen)=>{
      const {Chess}=await import('./vendor/chess.js');if(gen!==tag)return;
      const game=new Chess();if(g.state().chess)game.loadPgn(g.state().chess);
      let from=null,busy=false,promotion='q';const board=el('div',{class:'wl-gameboard wl-chess'}),msg=live('');
      const glyph={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
      const names={p:'pawn',q:'queen',r:'rook',k:'king',n:'knight',b:'bishop'};
      const who=(col)=>col==='w'?'White':'Black';
      function render(){
        board.replaceChildren();const legal=from?game.moves({square:from,verbose:true}).map(m=>m.to):[];
        game.board().flat().forEach((piece,i)=>{const sq='abcdefgh'[i%8]+(8-Math.floor(i/8)),allowed=legal.includes(sq);
          const css='square '+((i%8+Math.floor(i/8))%2?'dark':'light')+(allowed?' legal':'')+(sq===from?' selected':'');
          board.append(button(piece?glyph[piece.color+piece.type]:allowed?'•':'',()=>pick(sq),css,{'aria-label':sq+(piece?', '+who(piece.color)+' '+names[piece.type]:', empty')+(allowed?', legal move':'')}));
        });msg.textContent=game.isCheckmate()?who(game.turn()==='w'?'b':'w')+' wins by checkmate.':game.isDraw()?'Draw.':who(game.turn())+' to move'+(game.isCheck()?' · check.':'.');
      }
      async function save(){await g.change(v=>v.chess=game.pgn());}
      async function pick(sq){
        if(busy||game.isGameOver())return;const p=game.get(sq);
        if(p?.color===game.turn()){from=from===sq?null:sq;render();return;}
        const move=from&&game.moves({square:from,verbose:true}).find(m=>m.to===sq&&(!m.promotion||m.promotion===promotion));
        if(!move){msg.textContent='Select one of your pieces, then a marked destination.';return;}
        busy=true;try{game.move(move.san);from=null;await save();render();g.cue('leaf');}finally{busy=false;}
      }
      const choice=el('select',{'aria-label':'Promotion piece',onchange:e=>promotion=e.target.value},...['q','r','b','n'].map(k=>el('option',{value:k},names[k])));
      p.append(msg,board,row(el('label',{class:'wl-field'},'Promote to',choice),button('Undo move',async()=>{if(busy)return;game.undo();from=null;await save();render();}),button('New chess game',async()=>{if(busy)return;game.reset();from=null;await save();render();})),el('p',{},'Two players share a board. Select a piece to show its legal moves.'));render();
    })
  });return ()=>{tag++;abort?.abort();};
}
