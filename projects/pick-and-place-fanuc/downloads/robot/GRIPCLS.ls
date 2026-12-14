/PROG  GRIPCLS
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "3FG15 grip D50";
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
   1:  ! Close 3FG15 on the part ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! Compute Box WebLogic program on ;
   5:  ! DI1: external grip D50 mm, 40 N ;
   6:  ! (TODO). Out: R[5]=1 part ;
   7:  ! detected, 0 not. ;
   8:  R[5:Grip status]=0 ;
   9:  RO[2:Grip open]=OFF ;
  10:  RO[1:Grip close]=ON ;
  11:  ! Debug: R[30]=1 ;
  12:  ! simulates the gripper ;
  13:  ! (ROBOGUIDE, no Compute Box). ;
  14:  ! Must be 0 in production. ;
  15:  IF R[30:CBL sim gripper]=1,JMP LBL[9] ;
  16:  R[6:Poll count]=0 ;
  17:  LBL[1] ;
  18:  IF RI[1:Grip detected]=ON,JMP LBL[2] ;
  19:  WAIT .10(sec) ;
  20:  R[6:Poll count]=R[6:Poll count]+1 ;
  21:  ! 2 s timeout (20 x 0.1 s) ;
  22:  IF R[6:Poll count]<20,JMP LBL[1] ;
  23:  END ;
  24:  LBL[9] ;
  25:  WAIT .50(sec) ;
  26:  LBL[2] ;
  27:  R[5:Grip status]=1 ;
  28:  DO[5:Part in gripper]=ON ;
  29:  PAYLOAD[2] ;
/POS
/END
