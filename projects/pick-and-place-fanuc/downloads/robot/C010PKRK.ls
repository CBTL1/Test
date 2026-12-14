/PROG  C010PKRK
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case 10 pick rack";
PROG_SIZE	= 0;
CREATE		= DATE 26-12-14  TIME 12:00:00;
MODIFIED	= DATE 26-12-14  TIME 12:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 0;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= 1,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/APPL
/MN
   1:  ! Case 10: pick from rack slot ;
   2:  ! R[2] ;
   3:  ! Version 0.1.0 ;
   4:  ! M-10iD/12, R-30iB Plus ;
   5:  ! R[2] = rack slot 1..3 ;
   6:  IF R[2:Param]<1,JMP LBL[80] ;
   7:  IF R[2:Param]>3,JMP LBL[80] ;
   8:  IF RI[1:Grip detected]=ON,JMP LBL[81] ;
   9:  UTOOL_NUM=1 ;
  10:  UFRAME_NUM=1 ;
  11:  PR[10:Work]=PR[2:Rack slot1] ;
  12:  ! slot n: X = (n-1) x pitch in UF1 ;
  13:  R[7:Calc]=R[2:Param]-1 ;
  14:  R[7:Calc]=R[7:Calc]*R[11:Rack pitch] ;
  15:  PR[10,1]=R[7:Calc] ;
  16:  GO[3:Step]=1 ;
  17:  J PR[10:Work] 100% CNT50 Offset,PR[11:Rack above] ;
  18:  GO[3:Step]=2 ;
  19:  CALL GRIPOPN ;
  20:  IF R[5:Grip status]=0,JMP LBL[83] ;
  21:  GO[3:Step]=3 ;
  22:  L PR[10:Work] 500mm/sec CNT20 Offset,PR[13:Approach] ;
  23:  L PR[10:Work] 100mm/sec FINE ;
  24:  GO[3:Step]=4 ;
  25:  CALL GRIPCLS ;
  26:  IF R[5:Grip status]=0,JMP LBL[82] ;
  27:  GO[3:Step]=5 ;
  28:  L PR[10:Work] 500mm/sec CNT50 Offset,PR[11:Rack above] ;
  29:  R[3:Result]=1 ;
  30:  END ;
  31:  LBL[80] ;
  32:  R[3:Result]=5 ;
  33:  END ;
  34:  LBL[81] ;
  35:  ! Already holding a part ;
  36:  R[3:Result]=3 ;
  37:  END ;
  38:  LBL[82] ;
  39:  ! No part detected: open, retract ;
  40:  CALL GRIPOPN ;
  41:  L PR[10:Work] 250mm/sec FINE Offset,PR[11:Rack above] ;
  42:  R[3:Result]=2 ;
  43:  END ;
  44:  LBL[83] ;
  45:  ! Gripper did not open ;
  46:  L PR[10:Work] 250mm/sec FINE Offset,PR[11:Rack above] ;
  47:  R[3:Result]=2 ;
/POS
/END
